/**
 * Themes and accents. A theme is the paper and the type of the page; an accent is the one ink
 * printed on it, for fills and text alike, each tuned to read on its own ground.
 *
 * The colours themselves live in the stylesheet, keyed by `data-theme` and `data-accent` on
 * <html>, which index.html sets before the first paint so a light theme never flashes dark.
 * This file names the choices for Settings (lib/themes.ts keeps the one made); tests/themes.test.ts
 * holds the two in step and every ink to its contrast.
 *
 * A device setting, like the language: it shows on the sign-in screen too.
 */
export type ThemeId = 'dark' | 'light';

export interface Accent {
  id: string;
  name: { en: string; ru: string };
  /** For the swatch in Settings; the stylesheet has the same value. */
  ink: string;
}

export interface Theme {
  id: ThemeId;
  name: { en: string; ru: string };
  ground: string;
  fg: string;
  accents: Accent[];
}

/** No accent: the type colour does the accent's job. Every theme has it, last in the list. */
export const CLEAR = 'clear';

export const THEMES: Record<ThemeId, Theme> = {
  dark: {
    id: 'dark',
    name: { en: 'Dark', ru: 'Тёмная' },
    ground: '#0b0a09',
    fg: '#e9e1cd',
    accents: [
      { id: 'blood', name: { en: 'Blood', ru: 'Кровь' }, ink: '#db3325' },
      { id: 'amber', name: { en: 'Amber', ru: 'Янтарь' }, ink: '#ed8011' },
      { id: 'volt', name: { en: 'Volt', ru: 'Вольт' }, ink: '#b9e60f' },
      { id: 'neon', name: { en: 'Neon', ru: 'Неон' }, ink: '#ff2e7e' },
    ],
  },
  light: {
    id: 'light',
    name: { en: 'Light', ru: 'Светлая' },
    ground: '#ece5d4',
    fg: '#17130f',
    accents: [
      { id: 'blood', name: { en: 'Blood', ru: 'Кровь' }, ink: '#c81a10' },
      { id: 'federal', name: { en: 'Ultramarine', ru: 'Ультрамарин' }, ink: '#2b47b8' },
      { id: 'pine', name: { en: 'Pine', ru: 'Хвоя' }, ink: '#13786b' },
      { id: 'fluo', name: { en: 'Fuchsia', ru: 'Фуксия' }, ink: '#ca1f71' },
    ],
  },
};

export function accentsOf(theme: Theme): Accent[] {
  return [...theme.accents, { id: CLEAR, name: { en: 'No accent', ru: 'Без акцента' }, ink: theme.fg }];
}

/** An accent the theme does not have (amber on paper) falls back to that theme's first. */
export function accentFor(themeId: ThemeId, accentId: string): string {
  return accentsOf(THEMES[themeId]).some((a) => a.id === accentId) ? accentId : THEMES[themeId].accents[0]!.id;
}

// ---- contrast, for the tests and anything that has to choose type for a fill

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The ground or the type colour, whichever reads better on this fill. */
export const onFill = (theme: Theme, fill: string) => (contrast(theme.ground, fill) >= contrast(theme.fg, fill) ? theme.ground : theme.fg);
