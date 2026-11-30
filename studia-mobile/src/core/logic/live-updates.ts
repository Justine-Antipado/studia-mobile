// live-updates.ts: keeps every screen current without pulling down or signing in again.
//   - database triggers bump this user's rows in `data_signals` (migration 048) whenever something
//     they can see changes; Realtime delivers that, and every mounted query refetches in place
//   - a new row in `notifications` is also announced in the app
//   - the admin deactivating this account ends the session at once (the 'account' signal)
//   - Realtime sleeps while the app is in the background, so returning to it refetches too
// Mounted once in the root layout.
import { router } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { queryCache } from "@/core/data/cache/query-cache";
import { useUser } from "@/core/data/storage/session-store";
import { getSupabase, supabaseConfigured } from "@/core/data/supabase/client";
import { refreshAppStatus } from "@/core/logic/app-status";
import { signOut } from "@/core/logic/sign-out";
import { publishNotification, toIncoming } from "@/core/logic/notification-stream";
import type { Role } from "@/core/types/role";

/** Signals that arrive together (one save touches several tables) cause one refetch. */
const BATCH_MS = 400;
/** ...and a busy class (everyone submitting at once) causes at most one per this long. */
const MIN_GAP_MS = 3_000;
/** How often the open app re-reads its own account status (fallback for a missed 'account' signal). */
const ACCOUNT_POLL_MS = 20_000;

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let refreshedAt = 0;

function scheduleRefresh(): void {
  if (refreshTimer) return;
  const wait = Math.max(BATCH_MS, refreshedAt + MIN_GAP_MS - Date.now());
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refreshedAt = Date.now();
    queryCache.revalidateAll();
  }, wait);
}

type StatusRow = { status?: string } | null | undefined;

/**
 * True once this account can no longer use the app. Deactivated -> status 'inactive'; deleted by the
 * admin -> the row is gone (users are hard-deleted), so no row also means blocked.
 */
const isBlocked = (row: StatusRow) => !row || row.status !== "active";

/** Ends the session and sends the device to /auth with a banner explaining why. */
let forcingSignOut = false;
function forceSignOutBlocked(role: Role): void {
  // The poll, the signal and a foreground check can all land at once: sign out only one time.
  if (forcingSignOut) return;
  forcingSignOut = true;
  void signOut().finally(() => {
    forcingSignOut = false;
  });
  router.replace({ pathname: "/auth", params: { role, reason: "blocked" } });
}

async function checkAccount(role: Role): Promise<void> {
  const client = getSupabase();
  const { data } = await client.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return;
  // Only `status`: authenticated has no SELECT grant on users.deleted_at, and asking for it made every
  // check fail with "permission denied" -- which the error branch below silently ignored.
  const { data: row, error } = await client.from("users").select("status").eq("id", uid).maybeSingle();
  // A failed read (offline, a slow reconnect after switching apps/networks, any transient error)
  // is not proof the account was deactivated -- it is proof we could not ask. Treating "no answer"
  // the same as "blocked" signed real, active accounts out with a false "This account is
  // deactivated" banner. Only a row that actually says so may sign the device out.
  if (error) return;
  if (isBlocked(row)) forceSignOutBlocked(role);
}

export function useLiveUpdates(): void {
  const user = useUser();
  const signedIn = !!user;
  const role = user?.role;

  useEffect(() => {
    if (!signedIn || !role || !supabaseConfigured) return;
    let hidden = false;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        hidden = true;
        return;
      }
      if (!hidden) return;
      hidden = false;
      scheduleRefresh();
      void checkAccount(role);
    });
    // Safety net for the 'account' signal: if Realtime is down or the event is lost, a deactivated
    // user would otherwise keep using the app until the access token expires (up to an hour).
    void checkAccount(role);
    const poll = setInterval(() => {
      if (AppState.currentState === "active") void checkAccount(role);
    }, ACCOUNT_POLL_MS);
    return () => {
      sub.remove();
      clearInterval(poll);
    };
  }, [signedIn, role]);

  useEffect(() => {
    if (!signedIn || !role || !supabaseConfigured) return;
    const client = getSupabase();
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    void client.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id;
      if (cancelled || !uid) return;
      const mine = { schema: "public", filter: `user_id=eq.${uid}` } as const;

      let joined = false;
      const signals = client
        .channel(`signals:${uid}`)
        .on("postgres_changes", { ...mine, event: "*", table: "data_signals" }, (payload) => {
          const { scope } = payload.new as { scope?: string };
          if (scope === "account") void checkAccount(role);
          if (scope === "settings") void refreshAppStatus();
          else scheduleRefresh();
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // A re-join after a dropped connection: whatever changed meanwhile was never delivered.
          if (joined) scheduleRefresh();
          joined = true;
        });

      // A separate channel: the in-app toast must not depend on the signal subscription.
      const alerts = client
        .channel(`notifications:${uid}`)
        .on("postgres_changes", { ...mine, event: "INSERT", table: "notifications" }, (payload) => {
          scheduleRefresh();
          // Also announce it in the app: the OS banner is suppressed while Studia is in the
          // foreground, so this toast is what the user actually sees (B1).
          const incoming = toIncoming(payload.new);
          if (incoming) publishNotification(incoming);
        })
        .subscribe();

      cleanup = () => {
        void client.removeChannel(signals);
        void client.removeChannel(alerts);
      };
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [signedIn, role]);
}
