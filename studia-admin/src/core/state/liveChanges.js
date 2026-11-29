/**
 * LIVE CHANGES — "the data changed, refetch". The Layout feeds it from the server; every useAsync on
 * screen listens. Changes that arrive together cause one refetch, and a busy campus causes at most
 * one per MIN_GAP_MS.
 */
const BATCH_MS = 400;
const MIN_GAP_MS = 3000;

const listeners = new Set();
let timer = null;
let refreshedAt = 0;

export function notifyLiveChange() {
  if (timer) return;
  const wait = Math.max(BATCH_MS, refreshedAt + MIN_GAP_MS - Date.now());
  timer = setTimeout(() => {
    timer = null;
    refreshedAt = Date.now();
    listeners.forEach((l) => l());
  }, wait);
}

export function onLiveChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
