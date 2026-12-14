import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { langFrom } from '../src/lib/locale';
import { accentFor, accentsOf, CLEAR, contrast, onFill, THEMES } from '../src/lib/palette';

const css = readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8');

/** The declarations of the one rule with exactly this selector. */
function block(selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

/** Where the stylesheet keeps each theme's accent: the theme's own rule for its first. */
function selectorFor(themeId: 'dark' | 'light', accentId: string, first: boolean): string {
  if (first) return themeId === 'dark' ? ':root' : ":root[data-theme='light']";
  return themeId === 'dark' ? `:root:not([data-theme='light'])[data-accent='${accentId}']` : `:root[data-theme='light'][data-accent='${accentId}']`;
}

describe('themes and accents', () => {
  it('the stylesheet paints the grounds and type the settings list names', () => {
    expect(block(':root')['--ground']).toBe(THEMES.dark.ground);
    expect(block(':root')['--fg']).toBe(THEMES.dark.fg);
    expect(block(":root[data-theme='light']")['--ground']).toBe(THEMES.light.ground);
    expect(block(":root[data-theme='light']")['--fg']).toBe(THEMES.light.fg);
  });

  for (const theme of Object.values(THEMES)) {
    for (const [i, a] of theme.accents.entries()) {
      it(`${theme.id} ${a.id}: the same ink in both places, the right type on it, and it reads`, () => {
        const rule = block(selectorFor(theme.id, a.id, i === 0));
        expect(rule['--accent']).toBe(a.ink);
        expect(rule['--on-accent']).toBe(onFill(theme, a.ink));
        // Accents set small type too (labels, hints), so every ink clears the 4.5:1 body-text bar.
        expect(contrast(a.ink, theme.ground)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(onFill(theme, a.ink), a.ink)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('no accent is the type colour, in every theme', () => {
    const rule = block(":root[data-accent='clear']");
    expect(rule['--accent']).toBe('var(--fg)');
    expect(rule['--on-accent']).toBe('var(--ground)');
    for (const theme of Object.values(THEMES)) expect(accentsOf(theme).at(-1)!.id).toBe(CLEAR);
  });

  it('an accent the theme lacks falls back to its first; no accent travels between themes', () => {
    expect(accentFor('light', 'amber')).toBe('blood');
    expect(accentFor('dark', 'federal')).toBe('blood');
    expect(accentFor('light', CLEAR)).toBe(CLEAR);
    expect(accentFor('dark', 'neon')).toBe('neon');
  });
});

describe('the device language', () => {
  it('is the first preferred language the app speaks, English otherwise', () => {
    expect(langFrom(['ru-RU', 'en-US'])).toBe('ru');
    expect(langFrom(['ka-GE', 'ru'])).toBe('ru');
    expect(langFrom(['de-DE', 'en-GB', 'ru'])).toBe('en');
    expect(langFrom(['RU'])).toBe('ru');
    expect(langFrom(['ka', 'de'])).toBe('en');
    expect(langFrom([])).toBe('en');
  });
});
