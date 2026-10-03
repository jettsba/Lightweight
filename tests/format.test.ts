import { describe, expect, it } from 'vitest';
import { fmtClock, fmtDuration, parseDuration } from '../shared/format';

describe('fmtClock', () => {
  it('counts minutes and seconds', () => {
    expect(fmtClock(0)).toBe('00:00');
    expect(fmtClock(7)).toBe('00:07');
    expect(fmtClock(65)).toBe('01:05');
  });

  it('keeps counting minutes past an hour, right up to 89:59', () => {
    expect(fmtClock(60 * 60)).toBe('60:00');
    expect(fmtClock(90 * 60 - 1)).toBe('89:59');
  });

  it('switches to hours at ninety minutes', () => {
    expect(fmtClock(90 * 60)).toBe('01:30:00');
    expect(fmtClock(2 * 3600 + 5 * 60 + 9)).toBe('02:05:09');
  });

  it('never shows a negative clock', () => {
    expect(fmtClock(-30)).toBe('00:00');
  });
});

describe('timed sets', () => {
  it('reads seconds or minutes:seconds, with any separator the keypad has', () => {
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('1.30')).toBe(90);
    expect(parseDuration('1,05')).toBe(65);
    expect(parseDuration('1:75')).toBeNull();
    expect(parseDuration('')).toBeNull();
  });
  it('shows minutes and seconds', () => {
    expect(fmtDuration(90)).toBe('1:30');
    expect(fmtDuration(45)).toBe('0:45');
  });
});
