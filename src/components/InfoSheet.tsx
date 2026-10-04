import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ExerciseDef } from '../../shared/types';
import { useT } from '../lib/i18n';
import { mediaUrl } from '../lib/photo';
import { prescription } from './ExerciseSheet';
import { Icon } from './Icon';

/** Google's image results for how an exercise is done. The query is in the name's own script:
 *  a Cyrillic name finds Russian pages, a Latin one English ones, whatever the app's language. */
export function techniqueUrl(name: string): string {
  const suffix = /[а-яё]/i.test(name) ? 'техника выполнения' : 'exercise form';
  return `https://www.google.com/search?udm=2&q=${encodeURIComponent(`${name} ${suffix}`)}`;
}

/** What the plan says about an exercise: its tips, and a way to look the movement up. */
export function InfoSheet({ def, onClose }: { def: ExerciseDef; onClose: () => void }) {
  const t = useT();
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in');

  function close() {
    setPhase('out');
    setTimeout(onClose, 240);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On the body, not inside the card: a card isolates its own stacking, and the page's header and
  // action bar would paint over anything opened from within it.
  return createPortal(
    <div className="xs-layer" data-phase={phase} onAnimationEnd={() => phase === 'in' && setPhase('open')}>
      <div className="xs" role="dialog" aria-modal="true" aria-label={def.name}>
        <div className="xs-hd">
          <p className="disp">{def.name}</p>
          <button type="button" className="xs-x" aria-label={t.common.close} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="xs-body info-body">
          {def.photoId && <img className="info-photo" src={mediaUrl(def.photoId)} alt={t.ex.photoAlt(def.name)} />}
          {def.subtitle && <p className="info-sub">{def.subtitle}</p>}
          <p className="info-rx disp">
            {prescription(def, t.unit.m, t.unit.s)}
            <span>{t.card.role[def.role]}</span>
          </p>
          <h3 className="xs-h">{t.info.tips}</h3>
          {def.tips ? <p className="info-tips">{def.tips}</p> : <p className="hint-text">{t.info.noTips}</p>}
        </div>
        <div className="xs-ft">
          <a className="btn-go disp info-go" href={techniqueUrl(def.name)} target="_blank" rel="noopener noreferrer">
            {t.info.technique}
            <Icon name="forward" />
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
