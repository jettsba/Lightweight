import { useEffect, useState } from 'react';
import { create } from 'zustand';

/** A short confirmation — "Copied!" — as a pill the width of its words, centred on the screen.
 *  Not a toast: the toaster lines toasts up with the content column, which put a narrow one off
 *  centre. One at a time; a new one replaces the old. */
const usePill = create<{ text: string | null; n: number; show: (text: string) => void }>((set) => ({
  text: null,
  n: 0,
  show: (text) => set((s) => ({ text, n: s.n + 1 })),
}));

export const showPill = (text: string) => usePill.getState().show(text);

export function Pill() {
  const { text, n } = usePill();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!text) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1500);
    return () => clearTimeout(t);
  }, [text, n]);
  return (
    <div className="pill" data-on={visible || undefined} role="status" aria-live="polite">
      {text}
    </div>
  );
}
