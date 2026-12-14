import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { accentFor, THEMES, type ThemeId } from './palette';

export { accentsOf, CLEAR, THEMES, type ThemeId } from './palette';

/**
 * The theme and accent chosen on this device, painted onto <html> (the colours: lib/palette.ts).
 *
 * The theme is dark until chosen, the same black as the landing the visitor came from. `auto`
 * follows the device's light or dark appearance, live, so a phone that turns dark at night takes
 * the app with it; a device already here before dark became the default keeps `auto`, which it had. Each theme keeps its own accent, or a
 * switch to the other one and back would lose an ink the other theme does not have.
 * index.html reads the same keys before the first paint.
 */
export type ThemeMode = 'auto' | ThemeId;

const KEYS = { theme: 'lw.theme', accent: (t: ThemeId) => `lw.accent.${t}` };

const lightQuery = () => matchMedia('(prefers-color-scheme: light)');
const system = (): ThemeId => (lightQuery().matches ? 'light' : 'dark');

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Still switches for this visit.
  }
}

function storedMode(): ThemeMode {
  const v = read(KEYS.theme);
  if (v === 'dark' || v === 'light' || v === 'auto') return v;
  // Before 1.20.1 `auto` was the default and stored as nothing. A device signed in then (it holds
  // the last visit's cache) keeps it, written down, so signing out later does not repaint it.
  if (hadVisit()) {
    write(KEYS.theme, 'auto');
    return 'auto';
  }
  return 'dark';
}

function hadVisit(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith('lw.boot.')) return true;
  } catch {
    // No storage: a first visit as far as the theme goes.
  }
  return false;
}

const effective = (mode: ThemeMode): ThemeId => (mode === 'auto' ? system() : mode);
const accentOf = (theme: ThemeId) => accentFor(theme, read(KEYS.accent(theme)) ?? THEMES[theme].accents[0]!.id);

let version = 0;
const listeners = new Set<() => void>();

/** Onto <html>, where the stylesheet looks; and the browser's own chrome follows the ground. */
function paint(theme: ThemeId, accent: string) {
  const html = document.documentElement;
  html.dataset.theme = theme;
  html.dataset.accent = accent;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[theme].ground);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  version++;
  listeners.forEach((l) => l());
}

type State = {
  mode: ThemeMode;
  /** The theme on screen: the mode, or the device's when the mode is `auto`. */
  theme: ThemeId;
  accent: string;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: string) => void;
};

export const useTheme = create<State>((set, get) => {
  const show = (mode: ThemeMode) => {
    const theme = effective(mode);
    const accent = accentOf(theme);
    paint(theme, accent);
    set({ mode, theme, accent });
  };
  // The device turned light or dark: follow it, unless a theme was chosen.
  lightQuery().addEventListener('change', () => get().mode === 'auto' && show('auto'));
  const mode = storedMode();
  const theme = effective(mode);
  const accent = accentOf(theme);
  // index.html painted the same before the first frame; again here, so the two never disagree.
  paint(theme, accent);
  return {
    mode,
    theme,
    accent,
    setMode: (next) => {
      write(KEYS.theme, next);
      show(next);
    },
    setAccent: (id) => {
      const { mode, theme } = get();
      write(KEYS.accent(theme), accentFor(theme, id));
      show(mode);
    },
  };
});

/** The live value of a few tokens, re-read when the theme changes: the charts draw in SVG
 *  attributes, which take colours, not CSS variables. */
export function useTokens() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return { ground: v('--ground'), fg: v('--fg'), muted: v('--muted'), line2: v('--line-2'), accent: v('--accent') };
}
