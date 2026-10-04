import { Dialog } from '@base-ui/react/dialog';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import type { PlanSummary } from '../../shared/types';
import { api } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import { Icon } from './Icon';
import { showPill } from './Pill';

export const shareUrl = (code: string) => `${location.origin}/p/${code}`;

/** A toggle: the words on the left, centred against the switch on the right. */
function Switch({ on, label, hint, disabled, onChange }: { on: boolean; label: string; hint?: string; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="sw" disabled={disabled} onClick={() => onChange(!on)}>
      <span className="sw-text">
        {label}
        {hint && <i>{hint}</i>}
      </span>
      <span className="sw-track" aria-hidden="true">
        <span className="sw-knob" />
      </span>
    </button>
  );
}

/** Public or private, the code, the link, and whether start weights go along. */
export function ShareDialog({ plan, onClose }: { plan: PlanSummary; onClose: () => void }) {
  const t = useT();
  const load = useApp((s) => s.load);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState({ isPublic: plan.isPublic, code: plan.shareCode, weights: plan.shareWeights });

  async function change(isPublic: boolean, weights: boolean) {
    setBusy(true);
    try {
      if (isPublic) {
        const { code } = await api.publishPlan(plan.id, weights);
        setState({ isPublic, code, weights });
      } else {
        await api.unpublishPlan(plan.id);
        setState((s) => ({ ...s, isPublic: false }));
      }
      void load();
    } catch (e) {
      toast.error(errText(t, e, t.share.couldNotChange));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl(state.code!));
      showPill(t.share.copied);
    } catch {
      toast.error(t.card.copyFailed);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.code!);
      showPill(t.share.codeCopied);
    } catch {
      toast.error(t.card.copyFailed);
    }
  }

  async function send() {
    const url = shareUrl(state.code!);
    // The phone's own share sheet — Telegram, Messages, whatever the person uses.
    if (navigator.share) {
      try {
        await navigator.share({ title: plan.name, text: t.share.shareText(plan.name), url });
      } catch {
        // Closing the sheet is not an error.
      }
    } else void copy();
  }

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dlg-backdrop" />
        <Dialog.Popup className="dlg">
          <Dialog.Title className="disp">{t.share.title}</Dialog.Title>
          <Switch on={state.isPublic} label={t.share.public} disabled={busy} onChange={(v) => void change(v, state.weights)} />
          {state.isPublic && state.code ? (
            <>
              <div className="sh-code">
                <span>{t.share.code}</span>
                <span className="sh-code-row">
                  <b className="disp">{state.code}</b>
                  <button type="button" className="sq-btn" aria-label={t.share.copyCode} onClick={() => void copyCode()}>
                    <Icon name="copy" />
                  </button>
                </span>
                <span className="sh-url">{shareUrl(state.code).replace(/^https?:\/\//, '')}</span>
              </div>
              <Dialog.Description>{t.share.publicHint}</Dialog.Description>
              <Switch on={state.weights} label={t.share.weights} hint={t.share.weightsHint} disabled={busy} onChange={(v) => void change(true, v)} />
              <div className="dlg-actions">
                <button type="button" className="btn-fill" onClick={() => void send()}>
                  {t.share.share}
                </button>
                <button type="button" className="btn-line" onClick={() => void copy()}>
                  {t.share.copy}
                </button>
              </div>
            </>
          ) : (
            <Dialog.Description>{t.share.privateHint}</Dialog.Description>
          )}
          <Dialog.Close className="btn-line">{t.share.done}</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Seven digits on the number pad, then the plan's own page shows what it is before anything is added. */
export function CodeDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [code, setCode] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 7) return;
    onClose();
    navigate(`/p/${code}`);
  }
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dlg-backdrop" />
        <Dialog.Popup className="dlg">
          <Dialog.Title className="disp">{t.shared.enterTitle}</Dialog.Title>
          <Dialog.Description>{t.shared.enterHint}</Dialog.Description>
          <form className="dlg-actions" onSubmit={submit}>
            <input
              className="xs-in sh-in disp"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              maxLength={7}
              placeholder="0000000"
              aria-label={t.shared.codeAria}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 7))}
            />
            <button type="submit" className="btn-fill" disabled={code.length !== 7}>
              {t.shared.open}
            </button>
            <Dialog.Close className="btn-line">{t.shared.cancel}</Dialog.Close>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
