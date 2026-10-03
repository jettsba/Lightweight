import { type FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { errText, useT } from '../lib/i18n';
import { fmtLength, fmtWeight, parseLengthCm, parseWeightKg, useUnits } from '../lib/units';

/*
 * The sheet and the iOS keyboard have to arrive as one block, and the page behind must not move.
 * iOS gives a web page no say over either, so this works around what it does instead:
 *
 * 1. The keyboard only rises from inside the tap, for a field that already exists. The tap
 *    focuses `#kb-prime`, parked at the *top* of the screen: iOS sees it uncovered and has no
 *    reason to pan the page to reveal it. (Focusing the sheet's own field here was the old bug:
 *    it is still below the screen at that instant, so iOS shoved the whole page up to show it,
 *    and depending on timing the sheet ended up under the keyboard.)
 * 2. The sheet is drawn tall enough to sit on the keyboard from its first frame — its ink runs
 *    on behind the keys — so sheet and keyboard rise together and nothing shows between them.
 *    The height is a guess the first time and remembered after that.
 * 3. Once the sheet has landed, focus moves into its field. The keyboard stays up (focus moves
 *    between two fields), and the field is already above it, so iOS has nothing to reveal.
 *    Anything typed in the half second before that went into the parked field and is carried
 *    across.
 */

const PRIME_ID = 'kb-prime';
const prime = () => document.getElementById(PRIME_ID) as HTMLInputElement | null;

/** Call synchronously from the tap that opens a sheet. */
export function primeKeyboard() {
  const el = prime();
  if (!el) return;
  el.value = '';
  el.focus({ preventScroll: true });
}

const KB_KEY = 'lw.kb';
const touch = () => matchMedia('(pointer: coarse)').matches;

/** The last keyboard height seen on this device, or a guess for a phone's decimal pad with its
 *  accessory bar (≈ 42% of the screen on current iPhones). The guess leans high on purpose: the
 *  sheet can glide down onto a shorter keyboard, but growing its reserve is an instant jump.
 *  Zero with a mouse. */
function expectedKeyboard(): number {
  if (!touch()) return 0;
  try {
    const n = Number(localStorage.getItem(KB_KEY));
    if (n > 0) return n;
  } catch {
    // Private mode or blocked storage: the guess below is fine.
  }
  return Math.round(Math.max(screen.width, screen.height) * 0.46);
}

function rememberKeyboard(px: number) {
  try {
    localStorage.setItem(KB_KEY, String(px));
  } catch {
    // Not worth failing over.
  }
}

/** How much of `layer` the keyboard covers. Both rects are in layout-viewport coordinates, so
 *  this holds even while iOS has panned the visual viewport, and on a launch where it misreports
 *  the viewport height. */
function keyboardOver(layer: HTMLElement): number {
  const vv = window.visualViewport;
  if (!vv) return 0;
  const covered = layer.getBoundingClientRect().bottom - (vv.offsetTop + vv.height);
  // Below ~80px it is browser chrome settling, not a keyboard.
  return covered > 80 ? Math.round(covered) : 0;
}

export interface ValueSheetProps {
  open: boolean;
  /** What is being entered, e.g. "Body weight". */
  title: string;
  /** The line under it, e.g. "Enter new weight value". */
  hint: string;
  unit: string;
  /** Whether `initial` and the submitted value are a weight (kg) or a length (cm): the sheet
   *  shows and reads them in the active unit system, but always stores metric. */
  kind: 'weight' | 'length';
  initial: number | null;
  max: number;
  onSubmit: (value: number) => Promise<void>;
  /** Called once the closing animation has finished. */
  onClose: () => void;
}

type Phase = 'in' | 'open' | 'out';

const clean = (s: string) => s.replace(/[^\d.,]/g, '');

/** One number, entered from the bottom of the screen with the keyboard already up.
 *  Every log button in the app opens this. */
export function ValueSheet({ open, title, hint, unit, kind, initial, max, onSubmit, onClose }: ValueSheetProps) {
  const [phase, setPhase] = useState<Phase | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // `reserve` is the room held under the content for the keyboard, set as padding and changed
  // rarely; `kb` is where the keyboard actually is, followed with a compositor-only translate.
  const [kb, setKb] = useState(0);
  const [reserve, setReserve] = useState(0);
  const layerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const phaseRef = useRef<Phase | null>(null);
  phaseRef.current = phase;
  const t = useT();
  const sys = useUnits((s) => s.sys);
  const show = (v: number) => (kind === 'weight' ? fmtWeight(v, sys) : fmtLength(v, sys));
  const toMetric = (txt: string) => (kind === 'weight' ? parseWeightKg(txt, sys) : parseLengthCm(txt, sys));

  // Opening: before paint, so the first frame already has the right height and the right value.
  // Only on the closed → open edge: saving changes `initial` while the sheet is still leaving,
  // and that must not open it again.
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    const edge = open && !wasOpen.current;
    wasOpen.current = open;
    if (!edge) return;
    setText(initial === null ? '' : show(initial));
    setError(null);
    setBusy(false);
    const expect = document.activeElement === prime() ? expectedKeyboard() : 0;
    setKb(expect);
    setReserve(expect);
    setPhase('in');
  }, [open, initial]);

  /** Moves focus from the parked field into the sheet's, caret at the end. */
  const takeFocus = useCallback(() => {
    const el = inputRef.current;
    if (!el || document.activeElement === el) return;
    el.focus({ preventScroll: true });
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  // While the parked field holds the keyboard, whatever is typed belongs to the sheet.
  useEffect(() => {
    if (phase !== 'in') return;
    const el = prime();
    if (!el) return;
    const carry = () => {
      if (!el.value) return;
      const typed = el.value;
      el.value = '';
      setText((t) => clean(t + typed));
      setError(null);
    };
    el.addEventListener('input', carry);
    // A desktop, or a keyboard user: nothing was primed, so there is nothing to wait for.
    if (document.activeElement !== el) takeFocus();
    // If the rise animation is skipped (reduced motion) or never reports, hand over anyway.
    const t = setTimeout(() => setPhase((p) => (p === 'in' ? 'open' : p)), 700);
    return () => {
      el.removeEventListener('input', carry);
      clearTimeout(t);
    };
  }, [phase, takeFocus]);

  useEffect(() => {
    if (phase !== 'open') return;
    takeFocus();
    // A touch screen with no on-screen keyboard (an iPad on a hardware keyboard): the guess
    // was for a keyboard that never came, so drop to the bottom edge rather than float.
    const t = setTimeout(() => {
      const layer = layerRef.current;
      if (layer && keyboardOver(layer) === 0) setKb(0);
    }, 600);
    return () => clearTimeout(t);
  }, [phase, takeFocus]);

  // Follow the keyboard: settle the guess to the real height, and sink to the bottom edge if the
  // keyboard is put away with the sheet still open. Frozen while closing, so the two leave as one.
  useEffect(() => {
    if (phase === null || phase === 'out') return;
    const vv = window.visualViewport;
    const layer = layerRef.current;
    if (!vv || !layer) return;
    let raf = 0;
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // The page never scrolls. If iOS panned it anyway, put it back: the sheet is pinned
        // to the keyboard either way, and the background has to stay where it was.
        if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
        const over = keyboardOver(layer);
        if (over > 0) {
          setKb(over);
          setReserve((r) => Math.max(r, over));
          rememberKeyboard(over);
        } else if (phaseRef.current === 'open' && document.activeElement !== inputRef.current) {
          setKb(0);
        }
      });
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    window.addEventListener('scroll', sync);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      window.removeEventListener('scroll', sync);
    };
  }, [phase]);

  const dismiss = useCallback(() => {
    if (phaseRef.current === 'out' || phaseRef.current === null) return;
    (document.activeElement as HTMLElement | null)?.blur();
    setPhase('out');
  }, []);

  useEffect(() => {
    if (phase !== 'out') return;
    // The animation reports its own end; this is for when it is skipped.
    const t = setTimeout(() => {
      setPhase(null);
      onClose();
    }, 420);
    return () => clearTimeout(t);
  }, [phase, onClose]);

  useEffect(() => {
    if (phase === null) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phase, dismiss]);

  if (phase === null) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = toMetric(text);
    if (v === null || v <= 0 || v > max) {
      setError(t.sheet.between(max));
      return;
    }
    setBusy(true);
    try {
      await onSubmit(v);
      dismiss();
    } catch (err) {
      setError(errText(t, err, t.common.couldNotSave));
      setBusy(false);
    }
  }

  return (
    <div ref={layerRef} className="v-layer" data-phase={phase}>
      <button type="button" className="v-backdrop" aria-label={t.common.close} tabIndex={-1} onClick={dismiss} />
      <div
        ref={sheetRef}
        className="v-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ ['--kb' as string]: `${kb}px`, ['--kb-reserve' as string]: `${reserve}px` }}
        onAnimationEnd={(e) => {
          if (e.target !== sheetRef.current) return;
          if (phase === 'in') setPhase('open');
          if (phase === 'out') {
            setPhase(null);
            onClose();
          }
        }}
      >
        <form onSubmit={submit}>
          <p className="v-title disp">{title}</p>
          <p className="v-hint">{hint}</p>
          <label className="big-in">
            <input
              ref={inputRef}
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="—"
              size={Math.max(2, text.length)}
              value={text}
              aria-label={hint}
              aria-invalid={error ? true : undefined}
              // Tapped again after the keyboard was put away: lift the sheet to where the
              // keyboard will be *before* iOS looks, or it pans the page to reveal the field.
              onPointerDown={() => {
                if (kb === 0 && touch()) {
                  const h = expectedKeyboard();
                  sheetRef.current?.style.setProperty('--kb', `${h}px`);
                  sheetRef.current?.style.setProperty('--kb-reserve', `${Math.max(reserve, h)}px`);
                  setKb(h);
                  setReserve((r) => Math.max(r, h));
                }
              }}
              onChange={(e) => {
                setText(clean(e.target.value));
                setError(null);
              }}
            />
            <span>{unit}</span>
          </label>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn-fill" disabled={busy}>
            {busy ? t.common.saving : t.common.save}
          </button>
        </form>
      </div>
    </div>
  );
}
