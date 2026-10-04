import { useEffect, useState } from 'react';
import { create } from 'zustand';

type Kind = 'info' | 'error';

/** Every notice in the app — "Copied", "Calf saved", "Could not save" — as a pill the width of
 *  its words, centred on the screen. Not a toaster: it lined toasts up with the content column,
 *  which stretched a two-word notice across a monitor. One at a time; a new one replaces the old. */
const usePill = create<{ text: string | null; kind: Kind; n: number; show: (text: string, kind: Kind) => void }>((set) => ({
  text: null,
  kind: 'info',
  n: 0,
  show: (text, kind) => set((s) => ({ text, kind, n: s.n + 1 })),
}));

export const showPill = (text: string) => usePill.getState().show(text, 'info');

/** The same calls the toaster took, so a screen just says what happened. */
export const toast = Object.assign(showPill, {
  error: (text: string) => usePill.getState().show(text, 'error'),
});

export function Pill() {
  const { text, kind, n } = usePill();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!text) return;
    setVisible(true);
    // Long enough to read: an error longer, and a longer line a little longer.
    const t = setTimeout(() => setVisible(false), kind === 'error' ? 3500 : Math.max(1500, text.length * 60));
    return () => clearTimeout(t);
  }, [text, kind, n]);
  return (
    <div className="pill" data-on={visible || undefined} data-kind={kind} role={kind === 'error' ? 'alert' : 'status'} aria-live={kind === 'error' ? 'assertive' : 'polite'}>
      {text}
    </div>
  );
}
