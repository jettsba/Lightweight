import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LIMITS } from '../../shared/plan';
import type { ExerciseDef } from '../../shared/types';
import { api } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { mediaUrl, squarePhoto } from '../lib/photo';
import { Prescription } from './ExerciseSheet';
import { Icon } from './Icon';
import { showPill, toast } from './Pill';

/** Google's image results for how an exercise is done. The query is in the name's own script:
 *  a Cyrillic name finds Russian pages, a Latin one English ones, whatever the app's language. */
export function techniqueUrl(name: string): string {
  const suffix = /[а-яё]/i.test(name) ? 'техника выполнения' : 'exercise form';
  return `https://www.google.com/search?udm=2&q=${encodeURIComponent(`${name} ${suffix}`)}`;
}

export type InfoPatch = { tips: string; photoId: string | null };

/** An unsaved editor draft of the same plan would put the old tips back on its next Save, so the
 *  draft learns the new ones too (the key is the editor's, screens/PlanEditor.tsx). */
function patchDraft(planId: string, exerciseId: string, info: InfoPatch) {
  try {
    const key = `lw.plan.${planId}`;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const doc = JSON.parse(raw) as { days?: { items?: { id?: string; tips?: string; photoId?: string | null }[] }[] };
    for (const d of doc.days ?? []) for (const e of d.items ?? []) if (e.id === exerciseId) Object.assign(e, info);
    localStorage.setItem(key, JSON.stringify(doc));
  } catch {
    // A draft that cannot be read is the editor's problem, not this sheet's.
  }
}

/** What the plan says about an exercise: its tips, its photo, and a way to look the movement up.
 *  With `onSaved`, the pencil edits the tips and the photo in place, mid-workout too — nothing
 *  else about the exercise, so the workout goes on exactly as it was. */
export function InfoSheet({ def, onClose, onSaved }: { def: ExerciseDef; onClose: () => void; onSaved?: (info: InfoPatch) => void }) {
  const t = useT();
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in');
  const [editing, setEditing] = useState(false);
  const [tips, setTips] = useState(def.tips);
  const [photoId, setPhotoId] = useState(def.photoId);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const editingRef = useRef(false);
  editingRef.current = editing;

  function close() {
    setPhase('out');
    setTimeout(onClose, 240);
  }

  function edit() {
    setTips(def.tips);
    setPhotoId(def.photoId);
    setEditing(true);
  }

  useEffect(() => {
    // Escape backs out of the edit first, then closes.
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (editingRef.current ? setEditing(false) : close());
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(file: File) {
    setUploading(true);
    try {
      const { id } = await api.uploadPhoto(await squarePhoto(file));
      setPhotoId(id);
    } catch (e) {
      toast.error(errText(t, e, t.ex.couldNotUpload));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (busy || uploading || !onSaved) return;
    setBusy(true);
    try {
      const r = await api.saveInfo(def.id, { tips: tips.trim(), photoId });
      const info = { tips: r.tips, photoId: r.photoId };
      patchDraft(r.planId, def.id, info);
      onSaved(info);
      setEditing(false);
      showPill(t.info.saved);
    } catch (e) {
      toast.error(errText(t, e, t.info.couldNotSave));
    } finally {
      setBusy(false);
    }
  }

  // On the body, not inside the card: a card isolates its own stacking, and the page's header and
  // action bar would paint over anything opened from within it.
  return createPortal(
    <div className="xs-layer" data-phase={phase} onAnimationEnd={() => phase === 'in' && setPhase('open')}>
      <div className="xs" role="dialog" aria-modal="true" aria-label={def.name}>
        <div className="xs-hd">
          <p className="disp">{def.name}</p>
          <span className="xs-hd-acts">
            {onSaved && !editing && (
              <button type="button" className="xs-x" aria-label={t.info.edit} onClick={edit}>
                <Icon name="pencil" />
              </button>
            )}
            <button type="button" className="xs-x" aria-label={t.common.close} onClick={close}>
              <Icon name="close" />
            </button>
          </span>
        </div>

        {editing ? (
          <>
            <div className="xs-body info-body">
              <h3 className="xs-h">{t.ex.photo}</h3>
              {photoId && <img className="info-photo" src={mediaUrl(photoId)} alt={t.ex.photoAlt(def.name)} />}
              <span className="xs-photo-acts info-photo-acts">
                <button type="button" className="btn-line" disabled={uploading || busy} onClick={() => fileRef.current?.click()}>
                  {uploading ? t.ex.uploading : photoId ? t.ex.replacePhoto : t.ex.addPhoto}
                </button>
                {photoId && !uploading && (
                  <button type="button" className="btn-line" disabled={busy} onClick={() => setPhotoId(null)}>
                    {t.ex.removePhoto}
                  </button>
                )}
              </span>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void upload(file);
                }}
              />
              <p className="xs-note info-note">{t.ex.photoHint}</p>

              <h3 className="xs-h">{t.info.tips}</h3>
              <textarea
                className="xs-in xs-ta info-ta"
                rows={6}
                maxLength={LIMITS.tips}
                value={tips}
                placeholder={t.ex.tipsPh}
                aria-label={t.info.tips}
                onChange={(e) => setTips(e.target.value)}
              />
            </div>
            <div className="xs-ft info-ft">
              <button type="button" className="btn-line" disabled={busy} onClick={() => setEditing(false)}>
                {t.info.cancel}
              </button>
              <button type="button" className="btn-fill" disabled={busy || uploading} onClick={() => void save()}>
                {busy ? t.common.saving : t.common.save}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="xs-body info-body">
              {def.photoId && <img className="info-photo" src={mediaUrl(def.photoId)} alt={t.ex.photoAlt(def.name)} />}
              {def.subtitle && <p className="info-sub">{def.subtitle}</p>}
              <p className="info-rx disp">
                <span>
                  <Prescription e={def} secs />
                </span>
                <span className="info-role">{t.card.role[def.role]}</span>
              </p>
              <h3 className="xs-h">{t.info.tips}</h3>
              {def.tips ? <p className="info-tips">{def.tips}</p> : <p className="hint-text">{onSaved ? t.info.noTipsEdit : t.info.noTips}</p>}
            </div>
            <div className="xs-ft">
              <a className="btn-go disp info-go" href={techniqueUrl(def.name)} target="_blank" rel="noopener noreferrer">
                {t.info.technique}
                <Icon name="forward" />
              </a>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
