// sign-out.ts — the ONE way to end a session, and the one place caches are purged.
//
// SECURITY: the QueryCache and the image disk cache hold another user's class lists, submissions,
// grades and avatars. Dropping the session without clearing them would show the previous account's
// data to the next one on the same device, so every exit path (logout, role switch, a future
// token expiry) must go through here rather than calling setUser(null) on its own.
import { clearAvatarCache } from "@/core/data/avatars";
import { queryCache } from "@/core/data/cache/query-cache";
import { endRemoteSession } from "@/core/data/supabase/end-session";
import { clearCachedProfile } from "@/core/data/storage/cached-profile";
import { setUser } from "@/core/data/storage/session-store";
import { resetNotificationStream } from "@/core/logic/notification-stream";
import { unregisterPushToken } from "@/core/logic/push-notifications";
import { clearImageCache } from "@/shared/components/ui/app-image";

/** Query cache + image memory/disk cache. Never touches the session itself. */
export async function clearAllCaches(): Promise<void> {
  queryCache.clear();
  resetNotificationStream(); // the next account must not inherit "already announced" ids
  clearAvatarCache();
  await clearCachedProfile(); // the offline-launch copy of this account's profile
  await clearImageCache();
}

/** Clears the session and every cache. Navigation is the caller's job. */
export async function signOut(): Promise<void> {
  await unregisterPushToken(); // needs the live session, so it runs before the session is revoked
  await endRemoteSession(); // revoke the server session first
  setUser(null);
  await clearAllCaches();
}
