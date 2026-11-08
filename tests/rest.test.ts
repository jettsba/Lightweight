import { describe, expect, it } from 'vitest';
import { fmtHMS, restDigits, restFromDigits, restOf } from '../src/lib/rest';

const u = { h: 'h', m: 'm', s: 's' };

describe('fmtHMS', () => {
  it('shows only the units reached', () => {
    expect(fmtHMS(0, u)).toBe('0s');
    expect(fmtHMS(45.9, u)).toBe('45s');
    expect(fmtHMS(25 * 60 + 45, u)).toBe('25m 45s');
    expect(fmtHMS(3 * 60 + 5, u)).toBe('3m 05s');
    expect(fmtHMS(3600 + 25 * 60 + 45, u)).toBe('1h 25m 45s');
    expect(fmtHMS(3600, u)).toBe('1h 00m 00s');
    expect(fmtHMS(3600 + 5 * 60 + 3, u)).toBe('1h 05m 03s');
  });
});

describe('restOf', () => {
  it('is null before any set is typed', () => {
    expect(restOf([{ sets: 3, draft: { sets: ['', '', ''] } }])).toBeNull();
  });
  it('runs from the last typed set while sets remain', () => {
    expect(restOf([{ sets: 3, rest: 180, draft: { sets: ['12', '', ''], setAt: 100 } }])).toEqual({ since: 100, limit: 180 });
  });
  it('stops once every set is filled', () => {
    expect(restOf([{ sets: 3, draft: { sets: ['12', '14', '16'], setAt: 100 } }])).toBeNull();
  });
  it('is null for sets loaded from the server, with no typing time', () => {
    expect(restOf([{ sets: 3, draft: { sets: ['12', '', ''] } }])).toBeNull();
  });
  it('takes the latest set across a superset and stays until both are done', () => {
    const cards = [
      { sets: 2, draft: { sets: ['10', '10'], setAt: 100 } },
      { sets: 2, draft: { sets: ['8', ''], setAt: 200 } },
    ];
    expect(restOf(cards)).toEqual({ since: 200, limit: null });
  });
});

describe('rest field digits', () => {
  it('fills from the right', () => {
    expect(restFromDigits('3')).toBe(3);
    expect(restFromDigits('300')).toBe(180);
    expect(restFromDigits('130')).toBe(90);
  });
  it('reads 90 seconds as 1:30 and caps at 59:59', () => {
    expect(restFromDigits('90')).toBe(90);
    expect(restDigits(90)).toBe('130');
    expect(restFromDigits('9999')).toBe(3599);
  });
  it('treats zero and nothing as no rest', () => {
    expect(restFromDigits('')).toBeNull();
    expect(restFromDigits('0')).toBeNull();
    expect(restDigits(null)).toBe('');
    expect(restDigits(180)).toBe('300');
    expect(restDigits(45)).toBe('45');
  });
});
