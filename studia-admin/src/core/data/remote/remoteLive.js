/**
 * REMOTE LIVE — tells the portal that something it can show has changed.
 *
 * Database triggers bump the admin's own rows in `data_signals` (migration 048) and Realtime delivers
 * them. The rows carry no data: pages refetch through the same admin_* functions they already use.
 */
import { getSupabase } from './remoteAuth';

/** Calls onChange() whenever data changed. Returns the function that stops listening. */
export function subscribeToChanges(onChange) {
  let client;
  try {
    client = getSupabase();
  } catch {
    return () => {}; // not configured: the pages report that themselves
  }

  let channel = null;
  let stopped = false;
  client.auth.getSession().then(({ data }) => {
    const uid = data.session?.user.id;
    if (stopped || !uid) return;
    let joined = false;
    channel = client
      .channel(`signals:${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'data_signals', filter: `user_id=eq.${uid}` }, onChange)
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // A re-join after a dropped connection: whatever changed meanwhile was never delivered.
        if (joined) onChange();
        joined = true;
      });
  });

  return () => {
    stopped = true;
    if (channel) client.removeChannel(channel);
  };
}
