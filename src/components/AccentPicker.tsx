import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { useLang, useT } from '../lib/i18n';
import { accentsOf, CLEAR, THEMES, useTheme } from '../lib/themes';

/** The accent as a square of its ink; opens the theme's other inks in a short list. */
export function AccentPicker({ labelledBy }: { labelledBy: string }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { theme, accent, setAccent } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const list = accentsOf(THEMES[theme]);
  const current = list.find((a) => a.id === accent) ?? list[0]!;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const swatch = (id: string, ink: string) => (
    <span className={clsx('acc-sw', id === CLEAR && 'none')} style={{ ['--a' as string]: ink }} aria-hidden="true" />
  );

  return (
    <span className="acc" ref={ref}>
      <button
        type="button"
        className="acc-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelledBy} acc-current`}
        onClick={() => setOpen((o) => !o)}
      >
        {swatch(current.id, current.ink)}
        <span id="acc-current" className="acc-name">
          {current.name[lang]}
        </span>
      </button>
      {open && (
        <ul className="acc-menu" role="listbox" aria-label={t.settings.accent}>
          {list.map((a) => (
            <li key={a.id} className={a.id === CLEAR ? 'acc-clear' : undefined}>
              <button
                type="button"
                role="option"
                aria-selected={a.id === current.id}
                onClick={() => {
                  setAccent(a.id);
                  setOpen(false);
                }}
              >
                {swatch(a.id, a.ink)}
                <span>{a.name[lang]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
