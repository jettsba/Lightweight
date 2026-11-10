import { describe, expect, it } from 'vitest';
import { dropCache, load, peek, warm } from '../src/lib/cache';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('page cache', () => {
  it('joins a fetch already on its way', async () => {
    dropCache();
    let calls = 0;
    const d = deferred<number>();
    const fn = () => (calls++, d.promise);
    warm('a', fn);
    const p = load('a', fn);
    d.resolve(1);
    expect(await p).toBe(1);
    expect(calls).toBe(1);
    expect(peek('a')).toBe(1);
  });

  it('keeps a read that left before a write out of the cache', async () => {
    dropCache();
    const d = deferred<string>();
    const p = load('b', () => d.promise);
    dropCache();
    d.resolve('before the write');
    await p;
    expect(peek('b')).toBeUndefined();
  });

  it('drops everything on a write', async () => {
    dropCache();
    await load('c', async () => 1);
    expect(peek('c')).toBe(1);
    dropCache();
    expect(peek('c')).toBeUndefined();
  });
});
