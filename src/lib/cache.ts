import { useEffect, useState } from 'react';

/** The last answer to each read the profile tabs make (the journal, the body log). A page that
 *  comes back shows it at once and asks again underneath. Any write drops all of it: after one,
 *  a page waits for the server rather than show numbers the write may have changed. */
const values = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();
// Bumped by every write, so a read that left before it never lands in the cache.
let gen = 0;

export const peek = <T>(key: string) => values.get(key) as T | undefined;

/** Fetches the key again, joining a fetch already on its way. */
export function load<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const going = inflight.get(key);
  if (going) return going as Promise<T>;
  const at = gen;
  const p = fn().then(
    (v) => {
      if (at === gen) values.set(key, v);
      if (inflight.get(key) === p) inflight.delete(key);
      return v;
    },
    (e: unknown) => {
      if (inflight.get(key) === p) inflight.delete(key);
      throw e;
    },
  );
  inflight.set(key, p);
  return p;
}

/** Fetches the key unless it is cached or already on its way: warming a page before its tap. */
export function warm<T>(key: string, fn: () => Promise<T>) {
  if (!values.has(key) && !inflight.has(key)) load(key, fn).catch(() => {});
}

/** Something was written: nothing cached can be trusted, and open pages fetch again. */
export function dropCache() {
  gen++;
  values.clear();
  inflight.clear();
  for (const l of listeners) l();
}

/** Calls back after every write; returns the unsubscribe. */
export function onDrop(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/** The cached value at once when there is one, then the server's; again after any write. */
export function useCached<T>(key: string, fn: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => peek<T>(key));
  const [error, setError] = useState<unknown>(null);
  const [v, setV] = useState(0);
  // Whether the first paint already had it: only what the page waited for animates in.
  const [hadIt] = useState(() => values.has(key));
  useEffect(() => {
    return onDrop(() => setV((x) => x + 1));
  }, []);
  useEffect(() => {
    let alive = true;
    load(key, fn).then(
      (d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      },
      (e: unknown) => alive && setError(e),
    );
    return () => {
      alive = false;
    };
    // The fetcher is fixed per key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v]);
  return { data, error, hadIt };
}
