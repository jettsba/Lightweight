/** Sliding-window counters, in memory. One process serves the app, so there is nothing to
 *  share; the cost is that a deploy forgets everything, which is acceptable for limits whose
 *  windows are measured in minutes and hours.
 *
 *  With open signup these are not hygiene — they are the only thing standing between a public
 *  endpoint and someone spending the month's mail quota and the domain's reputation. */
const hits = new Map<string, number[]>();

export interface Limit {
  /** How many are allowed inside the window. */
  max: number;
  /** Window length in seconds. */
  windowSec: number;
}

export const LIMITS = {
  codePerEmail: { max: 3, windowSec: 15 * 60 },
  codePerIp: { max: 10, windowSec: 60 * 60 },
  verifyPerEmail: { max: 10, windowSec: 15 * 60 },
  /** The whole point: one person cannot burn the quota for everyone. */
  sendPerDay: { max: 200, windowSec: 24 * 60 * 60 },
  /** Looking up shared plans by code: plenty for a person, slow for anyone walking the codes. */
  sharedPerIp: { max: 30, windowSec: 10 * 60 },
  /** Photo uploads per account: a plan's worth, not a backup service. */
  mediaPerUser: { max: 60, windowSec: 60 * 60 },
  /** The admin: generous for a person clicking around, a wall for a stolen session scripting it. */
  adminPerOwner: { max: 300, windowSec: 10 * 60 },
} satisfies Record<string, Limit>;

/** Records a hit and says whether it was within the limit. Call once per attempt. */
export function allow(key: string, limit: Limit, now = Date.now()): boolean {
  const from = now - limit.windowSec * 1000;
  const kept = (hits.get(key) ?? []).filter((t) => t > from);
  if (kept.length >= limit.max) {
    hits.set(key, kept);
    return false;
  }
  kept.push(now);
  hits.set(key, kept);
  return true;
}

/** Drops windows nobody has touched, so a long-lived process does not accumulate keys. */
export function sweep(now = Date.now()): void {
  const longest = Math.max(...Object.values(LIMITS).map((l) => l.windowSec)) * 1000;
  for (const [key, times] of hits) {
    if (times.every((t) => t <= now - longest)) hits.delete(key);
  }
}

/** Tests only. */
export function reset(): void {
  hits.clear();
}
