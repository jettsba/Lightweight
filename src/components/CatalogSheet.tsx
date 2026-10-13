import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CATALOG, type CatalogExercise, GROUPS, type Muscle, type MuscleGroup, MUSCLES } from '../../shared/exercises';
import { useLang, useT } from '../lib/i18n';
import { Icon } from './Icon';

/** The common lifts by muscle group, over the exercise sheet: one tap fills the name in. */
export function CatalogSheet({ onPick, onClose }: { onPick: (item: CatalogExercise) => void; onClose: () => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const other = lang === 'ru' ? 'en' : 'ru';
  const [group, setGroup] = useState<MuscleGroup>('chest');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in');

  function close(then?: () => void) {
    setPhase('out');
    setTimeout(() => {
      then?.();
      onClose();
    }, 220);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopImmediatePropagation(), close());
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = CATALOG.filter((e) => e.group === group && (!muscle || e.muscle === muscle)).sort((a, b) => a[lang].localeCompare(b[lang], lang));

  return createPortal(
    <div className="xs-layer cat-layer" data-phase={phase} onAnimationEnd={() => phase === 'in' && setPhase('open')}>
      <div className="xs" role="dialog" aria-modal="true" aria-label={t.ex.catalog}>
        <div className="xs-hd">
          <p className="disp">{t.ex.catalog}</p>
          <button type="button" className="xs-x" aria-label={t.common.close} onClick={() => close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="cat-tabs" role="tablist" aria-label={t.ex.catalogGroups}>
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={g === group}
              onClick={() => {
                setGroup(g);
                setMuscle(null);
              }}
            >
              {t.ex.group[g]}
            </button>
          ))}
        </div>
        {/* The muscles of the group: keyed by it, so a new group's row comes in afresh. */}
        <div key={group} className="cat-tabs cat-sub" role="tablist" aria-label={t.ex.group[group]}>
          {([null, ...MUSCLES[group]] as (Muscle | null)[]).map((m, i) => (
            <button key={m ?? 'all'} type="button" role="tab" aria-selected={muscle === m} style={{ ['--i' as string]: i }} onClick={() => setMuscle(m)}>
              {m ? t.ex.muscle[m] : t.ex.allMuscles}
            </button>
          ))}
        </div>
        <ul className="xs-body cat-list" role="tabpanel" aria-label={t.ex.group[group]}>
          {list.map((e) => (
            <li key={e.en}>
              <button type="button" onClick={() => close(() => onPick(e))}>
                <b>{e[lang]}</b>
                {/* The English name under the Russian one; an English list has nothing to add. */}
                {lang === 'ru' && <i>{e[other]}</i>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
