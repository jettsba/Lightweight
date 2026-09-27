import { Dialog } from '@base-ui/react/dialog';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { parseNumber } from '../../shared/format';

export function ConfirmDialog({
  open, onOpenChange, title, description, children,
}: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dlg-backdrop" />
        <Dialog.Popup className="dlg">
          <Dialog.Title className="disp">{title}</Dialog.Title>
          {description && <Dialog.Description>{description}</Dialog.Description>}
          <div className="dlg-actions">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Bottom sheet with one big number field, for body weight and measurements. */
export function NumberSheet({
  open, onOpenChange, title, unit, initial, onSubmit, max = 400,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  unit: string;
  initial: number | null;
  onSubmit: (value: number) => Promise<void>;
  max?: number;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(initial === null ? '' : String(initial));
    setError(null);
    // Opened from the figure by keyboard, focus stays on the SVG unless we move it.
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open, initial]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseNumber(text);
    if (v === null || v <= 0 || v > max) {
      setError(`Enter a number between 1 and ${max}, like 71.5`);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(v);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dlg-backdrop" />
        <Dialog.Popup className="sheet" initialFocus={inputRef}>
          <Dialog.Title className="disp">{title}</Dialog.Title>
          <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
            <label className="big-in">
              <input
                ref={inputRef}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                value={text}
                aria-label={title}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'sheet-err' : undefined}
                onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ''))}
              />
              <span>{unit}</span>
            </label>
            {error && (
              <p id="sheet-err" className="field-error" style={{ margin: 0 }}>
                {error}
              </p>
            )}
            <button type="submit" className="btn-fill" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <Dialog.Close className="link" style={{ justifySelf: 'center' }}>
              Cancel
            </Dialog.Close>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
