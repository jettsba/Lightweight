import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmtKg, parseNumber } from '../../shared/format';

/** iOS raises the keyboard only from inside the tap that asked for it, and only for a field
 *  that already exists. Focusing the parked input during the tap keeps it up while the sheet
 *  mounts, so the sheet and the keyboard arrive as one block instead of one after the other.
 *  Call this synchronously from the handler that opens a sheet. */
export function primeKeyboard() {
  (document.getElementById('kb-prime') as HTMLInputElement | null)?.focus();
}

export interface ValueSheetProps {
  open: boolean;
  /** What is being entered, e.g. "Body weight". */
  title: string;
  /** The line under it, e.g. "Enter new weight value". */
  hint: string;
  unit: string;
  initial: number | null;
  max: number;
  onSubmit: (value: number) => Promise<void>;
  onClose: () => void;
}

/** One number, entered from the bottom of the screen with the keyboard already up.
 *  Every log button in the app opens this. */
export function ValueSheet({ open, title, hint, unit, initial, max, onSubmit, onClose }: ValueSheetProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  // Before paint, so the keyboard the tap raised never has a frame with nothing to type into.
  useLayoutEffect(() => {
    if (!open) return;
    setText(initial === null ? '' : fmtKg(initial));
    setError(null);
    setBusy(false);
    ref.current?.focus();
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseNumber(text);
    if (v === null || v <= 0 || v > max) {
      setError(`Enter a number between 1 and ${max}`);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(v);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="v-backdrop" aria-label="Close" onClick={onClose} />
      <div className="v-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <form onSubmit={submit}>
          <p className="v-title disp">{title}</p>
          <p className="v-hint">{hint}</p>
          <label className="big-in">
            <input
              ref={ref}
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="—"
              size={Math.max(2, text.length)}
              value={text}
              aria-label={hint}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setText(e.target.value.replace(/[^\d.,]/g, ''));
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
            {busy ? 'Saving…' : 'Save'}
          </button>
        </form>
      </div>
    </>
  );
}
