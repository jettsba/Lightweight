import { beforeEach, describe, expect, it } from 'vitest';
import { generateCode, hashToken, normaliseEmail, readCookie, sameHash } from '../server/auth';
import { allow, reset } from '../server/ratelimit';

describe('generateCode', () => {
  it('is always six digits, leading zeros included', () => {
    const codes = Array.from({ length: 4000 }, () => generateCode());
    expect(codes.every((c) => /^\d{6}$/.test(c))).toBe(true);
    // A code starting with 0 is one in ten; over four thousand draws, never seeing one would
    // mean the padding is missing.
    expect(codes.some((c) => c.startsWith('0'))).toBe(true);
  });

  it('does not repeat itself in any obvious way', () => {
    const codes = new Set(Array.from({ length: 500 }, () => generateCode()));
    expect(codes.size).toBeGreaterThan(450);
  });
});

describe('hashToken', () => {
  it('is stable, and nothing about the input survives it', () => {
    expect(hashToken('123456')).toBe(hashToken('123456'));
    expect(hashToken('123456')).not.toBe(hashToken('123457'));
    expect(hashToken('123456')).toHaveLength(64);
    expect(hashToken('123456')).not.toContain('123456');
  });

  it('compares equal hashes and rejects different ones', () => {
    expect(sameHash(hashToken('a'), hashToken('a'))).toBe(true);
    expect(sameHash(hashToken('a'), hashToken('b'))).toBe(false);
    expect(sameHash('abc', hashToken('a'))).toBe(false);
  });
});

describe('readCookie', () => {
  it('finds the one it is asked for', () => {
    expect(readCookie('a=1; lw_session=tok; b=2', 'lw_session')).toBe('tok');
    expect(readCookie('lw_session=tok', 'lw_session')).toBe('tok');
    expect(readCookie('lw_session="quoted"', 'lw_session')).toBe('quoted');
  });

  it('is null when there is nothing to find', () => {
    expect(readCookie(null, 'lw_session')).toBeNull();
    expect(readCookie('other=1', 'lw_session')).toBeNull();
    expect(readCookie('lw_session=', 'lw_session')).toBeNull();
    // A different cookie whose name ends with ours must not match.
    expect(readCookie('xlw_session=tok', 'lw_session')).toBeNull();
  });
});

describe('normaliseEmail', () => {
  it('trims and lowercases', () => {
    expect(normaliseEmail('  Max@Example.COM ')).toBe('max@example.com');
  });

  it('rejects what cannot be an address', () => {
    for (const bad of ['', 'max', 'max@', '@example.com', 'max example@a.com', 'max@example', 42, null]) {
      expect(normaliseEmail(bad)).toBeNull();
    }
  });
});

describe('rate limit', () => {
  beforeEach(reset);

  it('allows up to the limit and then stops', () => {
    const limit = { max: 3, windowSec: 60 };
    expect([1, 2, 3].map(() => allow('k', limit))).toEqual([true, true, true]);
    expect(allow('k', limit)).toBe(false);
  });

  it('keeps separate counts per key', () => {
    const limit = { max: 1, windowSec: 60 };
    expect(allow('a', limit)).toBe(true);
    expect(allow('b', limit)).toBe(true);
    expect(allow('a', limit)).toBe(false);
  });

  it('lets the window slide', () => {
    const limit = { max: 2, windowSec: 60 };
    const t0 = Date.now();
    expect(allow('k', limit, t0)).toBe(true);
    expect(allow('k', limit, t0)).toBe(true);
    expect(allow('k', limit, t0)).toBe(false);
    expect(allow('k', limit, t0 + 61_000)).toBe(true);
  });
});
