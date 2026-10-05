import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { accentFor, THEMES, type ThemeId } from './palette';

export { accentsOf, CLEAR, THEMES, type ThemeId } from './palette';

/** The theme and accent chosen on this device, painted onto <html> (the colours: lib/palette.ts). */
const KEYS = { theme: 'lw.theme', accent: 'lw.accent' };

function stored(): { theme: ThemeId; accent: string } {
  let theme: ThemeId = 'dark';
  let accent = 'blood';
  try {
    if (localStorage.getItem(KEYS.theme) === 'light') theme = 'light';
    accent = localStorage.getItem(KEYS.accent) ?? accent;
  } catch {
    // Storage blocked: dark and blood.
  }
  return { theme, accent: accentFor(theme, accent) };
}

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

export const useTheme = create<{ theme: ThemeId; accent: string; set: (theme: ThemeId, accent: string) => void }>((set) => ({
  ...stored(),
  set: (theme, accentIn) => {
    // The same ink if the other paper has it; otherwise that paper's first.
    const accent = accentFor(theme, accentIn);
    try {
      localStorage.setItem(KEYS.theme, theme);
      localStorage.setItem(KEYS.accent, accent);
    } catch {
      // Still switches for this visit.
    }
    paint(theme, accent);
    set({ theme, accent });
  },
}));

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
