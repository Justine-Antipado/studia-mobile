// cached-profile.ts — the last profile read for the signed-in account, kept on the device so that
// launching offline (or on a weak signal) still opens the app instead of signing the user out.
//
// Only a convenience copy: the server stays the authority. Live updates re-check the account once
// the network is back and sign out a deactivated user. Cleared by core/logic/sign-out.ts.
import { deviceStore, STORAGE_PREFIX } from "@/core/data/storage/key-value-store";

const KEY = `${STORAGE_PREFIX}cached-profile`;

export async function saveCachedProfile(userId: string, profile: unknown): Promise<void> {
  await deviceStore.set(KEY, JSON.stringify({ userId, profile }));
}

/** The cached profile of `userId`, or null when there is none (or it belongs to someone else). */
export async function loadCachedProfile(userId: string): Promise<unknown> {
  const raw = await deviceStore.get(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { userId?: unknown; profile?: unknown };
    return parsed.userId === userId ? (parsed.profile ?? null) : null;
  } catch {
    return null;
  }
}

export async function clearCachedProfile(): Promise<void> {
  await deviceStore.remove(KEY);
}
