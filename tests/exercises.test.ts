import { describe, expect, it } from 'vitest';
import { CATALOG, GROUPS, MUSCLES, searchCatalog } from '../shared/exercises';

describe('the exercise catalog', () => {
  it('names every lift in both languages, once, in a known group', () => {
    expect(new Set(CATALOG.map((e) => e.en.toLowerCase())).size).toBe(CATALOG.length);
    expect(new Set(CATALOG.map((e) => e.ru.toLowerCase())).size).toBe(CATALOG.length);
    for (const e of CATALOG) {
      expect(e.en.trim() && e.ru.trim()).toBeTruthy();
      expect(GROUPS).toContain(e.group);
    }
    for (const g of GROUPS) expect(CATALOG.some((e) => e.group === g)).toBe(true);
  });

  it("files every lift under a muscle of its own group, and leaves no muscle empty", () => {
    for (const e of CATALOG) expect(MUSCLES[e.group] as readonly string[]).toContain(e.muscle);
    for (const g of GROUPS) for (const m of MUSCLES[g]) expect(CATALOG.some((e) => e.muscle === m), m).toBe(true);
  });

  it('answers in the language typed, best match first', () => {
    const ru = searchCatalog('жим');
    expect(ru[0]!.lang).toBe('ru');
    expect(ru[0]!.item.ru.toLowerCase().startsWith('жим')).toBe(true);
    expect(searchCatalog('bench')[0]!.item.en).toBe('Bench press');
    // A word inside the name, yo (U+0451) typed as е, and punctuation ignored.
    expect(searchCatalog('л\u0451жа').map((r) => r.item.en)).toEqual(searchCatalog('лежа').map((r) => r.item.en));
    expect(searchCatalog('лежа').length).toBeGreaterThan(0);
    expect(searchCatalog('приседан').some((r) => r.item.en === 'Back squat')).toBe(true);
    expect(searchCatalog('farmers')[0]!.item.en).toBe("Farmer's walk");
    expect(searchCatalog('').length).toBe(0);
  });
});
