import type { Bootstrap } from '../../shared/types';

/** The last bootstrap this device saw, so a cold start draws the app at once from it while the
 *  fresh one is fetched, instead of skeleton blocks for the length of a round trip. Keyed by the
 *  build: a new build may read the data differently, so it starts from the network once. */
const PREFIX = 'lw.boot.';
const KEY = PREFIX + __APP_VERSION__;

export function readBoot(): Bootstrap | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as Bootstrap) : null;
  } catch {
    return null;
  }
}

export function writeBoot(b: Bootstrap) {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    // Storage full or blocked: the app still works, it just waits for the network next time.
  }
}

/** Signing out, losing the session or deleting the account: nothing of it stays on the device. */
export function dropBoot() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) localStorage.removeItem(k);
    }
  } catch {
    // Nothing to clean if storage is unavailable.
  }
}
