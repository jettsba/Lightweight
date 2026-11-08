import clsx from 'clsx';
import { Fragment, useEffect, useRef, useState } from 'react';
import { toast } from '../components/Pill';
import { blankExercise, type ExerciseDoc, type Issue, LETTERS, LIMITS, type PlanDoc, slotsOf, validatePlan } from '../../shared/plan';
import { ExerciseSheet, Prescription } from '../components/ExerciseSheet';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api } from '../lib/api';
import { errText, useT } from '../lib/i18n';
import { canLink, canMove, link, linked, move, removeAt, runOf, unlink } from '../lib/planEdit';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import { fmtHMS } from '../lib/rest';
import { UnitTime } from '../components/Clock';

const empty = (): PlanDoc => ({ name: '', description: '', weeks: null, days: [{ title: '', items: [] }] });
const draftKey = (id: string | null) => `lw.plan.${id ?? 'new'}`;

/** The editor keeps its work on the device until Save, so leaving the screen loses nothing. */
function readDraft(id: string | null): PlanDoc | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as PlanDoc) : null;
  } catch {
    return null;
  }
}
function writeDraft(id: string | null, doc: PlanDoc | null) {
  try {
    if (doc) localStorage.setItem(draftKey(id), JSON.stringify(doc));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // Storage blocked: the edit still works, it just does not survive leaving.
  }
}

type Sheet = { day: number; item: number | null; showIssues?: boolean };

export function PlanEditor({ id }: { id: string | null }) {
  const t = useT();
  const load = useApp((s) => s.load);
  const [base, setBase] = useState<string | null>(null);
  const [doc, setDoc] = useState<PlanDoc | null>(null);
  const [restored, setRestored] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [armDay, setArmDay] = useState<number | null>(null);
  const [armDelete, setArmDelete] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // ---- load: the saved plan, unless this device holds unsaved edits of it
  useEffect(() => {
    let alive = true;
    const draft = readDraft(id);
    const from = id ? api.plan(id) : Promise.resolve(empty());
    from
      .then((d) => {
        if (!alive) return;
        setBase(JSON.stringify(d));
        if (draft && JSON.stringify(draft) !== JSON.stringify(d)) {
          setDoc(draft);
          setRestored(true);
        } else setDoc(d);
      })
      .catch((e: unknown) => alive && setLoadError(errText(t, e, t.editor.couldNotLoad)));
    api
      .exerciseNames()
      .then((r) => alive && setNames(r.names))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!doc || base === null) return;
    writeDraft(id, JSON.stringify(doc) === base ? null : doc);
  }, [doc, base, id]);

  useEffect(() => {
    if (armDay === null) return;
    const tm = setTimeout(() => setArmDay(null), 3500);
    return () => clearTimeout(tm);
  }, [armDay]);
  useEffect(() => {
    if (!armDelete) return;
    const tm = setTimeout(() => setArmDelete(false), 4000);
    return () => clearTimeout(tm);
  }, [armDelete]);

  if (loadError) {
    return (
      <>
        <Header />
        <main className="screen">
          <div className="center-note">
            <h2 className="disp">{t.editor.couldNotLoad}</h2>
            <p>{loadError}</p>
          </div>
        </main>
      </>
    );
  }
  if (!doc) {
    return (
      <>
        <Header />
        <main className="screen" aria-busy="true">
          <div className="sk" style={{ height: 300, marginTop: 30 }} />
        </main>
      </>
    );
  }

  const issues = validatePlan(doc);
  const bad = (path: string) => shown && issues.some((i) => i.path === path || i.path.startsWith(`${path}.`));
  const msg = (path: string) => {
    const i = issues.find((x) => x.path === path || x.path.startsWith(`${path}.`));
    return i ? t.editor.issue[i.code] : null;
  };
  const d = Math.min(day, doc.days.length - 1);
  const cur = doc.days[d]!;
  const slots = slotsOf(cur.items);

  const patch = (p: Partial<PlanDoc>) => setDoc((x) => (x ? { ...x, ...p } : x));
  const patchDay = (i: number, p: Partial<PlanDoc['days'][number]>) =>
    setDoc((x) => (x ? { ...x, days: x.days.map((dd, k) => (k === i ? { ...dd, ...p } : dd)) } : x));
  const setItems = (items: ExerciseDoc[]) => patchDay(d, { items });

  function addDay() {
    if (doc!.days.length >= LIMITS.days) return;
    patch({ days: [...doc!.days, { title: '', items: [] }] });
    setDay(doc!.days.length);
  }
  function removeDay(i: number) {
    if (armDay !== i) return setArmDay(i);
    setArmDay(null);
    const days = doc!.days.filter((_, k) => k !== i);
    patch({ days: days.length ? days : [{ title: '', items: [] }] });
    setDay(Math.max(0, Math.min(d, days.length - 1) - (i < d ? 1 : 0)));
  }

  /** Takes the person to the first problem: the field, its day, or the exercise it is in. */
  function goTo(first: Issue) {
    const parts = first.path.split('.');
    if (parts[0] !== 'days' || parts.length < 2) {
      const el = document.querySelector<HTMLElement>(`[data-path="${first.path}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.querySelector<HTMLInputElement>('input, textarea')?.focus({ preventScroll: true });
      return;
    }
    const di = Number(parts[1]);
    setDay(di);
    if (parts[2] === 'items' && parts[3] !== undefined) {
      setSheet({ day: di, item: Number(parts[3]), showIssues: true });
      return;
    }
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-path="${parts.slice(0, 3).join('.')}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    });
  }

  async function save() {
    if (issues.length) {
      setShown(true);
      goTo(issues[0]!);
      return;
    }
    setBusy(true);
    try {
      if (id) await api.savePlan(id, doc!);
      else await api.createPlan(doc!);
      writeDraft(id, null);
      await load();
      toast(id ? t.editor.saved : t.editor.created);
      navigate('/plans');
    } catch (e) {
      toast.error(errText(t, e, t.editor.couldNotSave));
      setBusy(false);
    }
  }

  async function duplicate() {
    if (!id) return;
    setBusy(true);
    try {
      await api.duplicatePlan(id, t.editor.copyName(doc!.name));
      await load();
      toast(t.editor.duplicated);
      navigate('/plans');
    } catch (e) {
      toast.error(errText(t, e, t.common.didNotWork));
      setBusy(false);
    }
  }

  async function remove() {
    if (!id) return;
    if (!armDelete) return setArmDelete(true);
    setBusy(true);
    try {
      await api.deletePlan(id);
      writeDraft(id, null);
      await load();
      toast(t.editor.deleted);
      navigate('/plans');
    } catch (e) {
      toast.error(errText(t, e, t.common.didNotWork));
      setBusy(false);
      setArmDelete(false);
    }
  }

  function discard() {
    writeDraft(id, null);
    setDoc(base ? (JSON.parse(base) as PlanDoc) : empty());
    setRestored(false);
    setShown(false);
  }

  const sheetItem = sheet && sheet.item !== null ? doc.days[sheet.day]?.items[sheet.item] : null;

  return (
    <>
      <Header />
      <main className="screen pe pe-editor">
        {/* Two halves on a desktop — the plan on the left, its days on the right; on a phone both
            wrappers are display: contents and the page reads top to bottom as before. */}
        <div className="pe-meta">
          <div ref={topRef} className="pe-top">
            <button type="button" className="link back" onClick={() => navigate('/plans')}>
              {t.editor.back}
            </button>
            <h1 className="section-h disp">{id ? t.editor.editTitle : t.editor.newTitle}</h1>
            {restored && (
              <p className="pe-restored">
                {t.editor.restored}{' '}
                <button type="button" className="link" onClick={discard}>
                  {t.editor.discard}
                </button>
              </p>
            )}
        </div>

        <div className={clsx('xs-f', bad('name') && 'bad')} data-path="name">
          <span className="xs-l">{t.editor.name}</span>
          <input className="xs-in pe-name disp" value={doc.name} maxLength={LIMITS.name} placeholder={t.editor.namePh} onChange={(e) => patch({ name: e.target.value })} />
          {bad('name') && <span className="xs-err">{msg('name')}</span>}
        </div>
        <div className={clsx('xs-f', bad('description') && 'bad')} data-path="description">
          <span className="xs-l">
            {t.editor.description}
            <i>{t.editor.optional}</i>
          </span>
          <input className="xs-in" value={doc.description} maxLength={LIMITS.description} placeholder={t.editor.descriptionPh} onChange={(e) => patch({ description: e.target.value })} />
        </div>
        <div className={clsx('xs-f', bad('weeks') && 'bad')} data-path="weeks">
          <span className="xs-l">
            {t.editor.weeks}
            <i>{t.editor.optional}</i>
          </span>
          <input
            className="xs-in pe-weeks"
            inputMode="numeric"
            maxLength={3}
            value={doc.weeks === null ? '' : String(doc.weeks)}
            placeholder={t.editor.weeksPh}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '');
              patch({ weeks: v === '' ? null : Number(v) });
            }}
          />
          {bad('weeks') && <span className="xs-err">{msg('weeks')}</span>}
        </div>

        </div>
        <div className="pe-body">
          <div className="pe-days" role="tablist" aria-label={t.editor.days} data-path="days">
            {doc.days.map((dd, i) => (
              <span key={i} className={clsx('pe-tab', i === d && 'on', bad(`days.${i}`) && 'bad')}>
                <button type="button" role="tab" aria-selected={i === d} className="disp" onClick={() => setDay(i)}>
                  {LETTERS[i]}
                </button>
                <button
                  type="button"
                  className={clsx('pe-tab-x', armDay === i && 'armed')}
                  aria-label={armDay === i ? t.editor.tapRemoveDay(LETTERS[i]!) : t.editor.removeDay(LETTERS[i]!)}
                  onClick={() => removeDay(i)}
                >
                  <Icon name="close" />
                </button>
                {dd.items.length === 0 && i !== d && <span className="sr-only">{t.editor.emptyDay}</span>}
              </span>
            ))}
            {doc.days.length < LIMITS.days && (
              <button type="button" className="pe-tab-add" aria-label={t.editor.addDay} onClick={addDay}>
                <Icon name="plus" />
              </button>
            )}
        </div>

        <div className={clsx('xs-f', bad(`days.${d}.title`) && 'bad')} data-path={`days.${d}.title`}>
          <span className="xs-l">
            {t.editor.dayTitle} · {LETTERS[d]}
          </span>
          <input className="xs-in" value={cur.title} maxLength={LIMITS.dayTitle} placeholder={t.editor.dayTitlePh} onChange={(e) => patchDay(d, { title: e.target.value })} />
          {bad(`days.${d}.title`) && <span className="xs-err">{msg(`days.${d}.title`)}</span>}
        </div>

        <ol className="pe-list">
          {cur.items.map((it, i) => {
            const [s, e] = runOf(cur.items, i);
            const grouped = s !== e;
            return (
              <Fragment key={i}>
                <li className={clsx('pe-item', grouped && 'grp', grouped && i === s && 'grp-s', grouped && i === e && 'grp-e', bad(`days.${d}.items.${i}`) && 'bad')}>
                  {grouped && i === s && <span className="pe-grp-l">{t.editor.superset}</span>}
                  <button type="button" className="pe-open" onClick={() => setSheet({ day: d, item: i })}>
                    <span className="pe-slot disp">{slots[i]}</span>
                    <span className="pe-name-l">
                      <b>{it.name || '—'}</b>
                      <span>
                        <Prescription e={it} />
                        {it.hasDrop ? ` · ${t.card.drop.toLowerCase()}` : ''}
                        {it.rest ? (
                          <>
                            {' · '}
                            {t.ex.restWord} <UnitTime text={fmtHMS(it.rest, t.unit.hms)} />
                          </>
                        ) : null}
                      </span>
                    </span>
                  </button>
                  <span className="pe-move">
                    <button type="button" aria-label={t.editor.up(it.name)} disabled={!canMove(cur.items, i, -1)} onClick={() => setItems(move(cur.items, i, -1))}>
                      <Icon name="up" />
                    </button>
                    <button type="button" aria-label={t.editor.down(it.name)} disabled={!canMove(cur.items, i, 1)} onClick={() => setItems(move(cur.items, i, 1))}>
                      <Icon name="next" />
                    </button>
                  </span>
                </li>
                {i < cur.items.length - 1 && (
                  <li className={clsx('pe-gap', linked(cur.items, i) && 'in')} aria-hidden={!linked(cur.items, i) && !canLink(cur.items, i)}>
                    {linked(cur.items, i) ? (
                      <button type="button" onClick={() => setItems(unlink(cur.items, i))}>
                        {t.editor.unlink}
                      </button>
                    ) : canLink(cur.items, i) ? (
                      <button type="button" onClick={() => setItems(link(cur.items, i))}>
                        {t.editor.link}
                      </button>
                    ) : null}
                  </li>
                )}
              </Fragment>
            );
          })}
        </ol>
        {cur.items.length === 0 && <p className="hint-text">{t.editor.emptyDay}</p>}
        <button
          type="button"
          className={clsx('btn-line pe-add', bad(`days.${d}.items`) && 'bad')}
          data-path={`days.${d}.items`}
          disabled={cur.items.length >= LIMITS.items}
          onClick={() => setSheet({ day: d, item: null })}
        >
          <Icon name="plus" /> {t.editor.addExercise}
        </button>
        {bad(`days.${d}.items`) && cur.items.length === 0 && <p className="xs-err">{msg(`days.${d}.items`)}</p>}

        {id && (
          <div className="pe-danger">
            <button type="button" className="btn-line" disabled={busy} onClick={() => void duplicate()}>
              {t.editor.duplicate}
            </button>
            <button type="button" className={armDelete ? 'btn-line danger' : 'btn-line'} disabled={busy} onClick={() => void remove()}>
              {armDelete ? t.editor.tapDelete : t.editor.deletePlan}
            </button>
          </div>
        )}

        <div className="pe-save">
          {shown && issues.length > 0 && <p className="xs-err">{t.editor.toFix(issues.length)}</p>}
          <button type="button" className={clsx('btn-go disp', issues.length > 0 && 'dim')} disabled={busy} onClick={() => void save()}>
            {busy ? t.editor.saving : id ? t.editor.save : t.editor.create}
          </button>
        </div>
        </div>
      </main>

      {sheet && (
        <ExerciseSheet
          key={`${sheet.day}.${sheet.item ?? 'new'}`}
          initial={sheetItem ?? blankExercise()}
          isNew={sheet.item === null}
          names={names}
          showIssues={sheet.showIssues}
          onClose={() => setSheet(null)}
          onRemove={() => {
            if (sheet.item !== null) patchDay(sheet.day, { items: removeAt(doc.days[sheet.day]!.items, sheet.item) });
            setSheet(null);
          }}
          onDone={(e) => {
            const items = [...doc.days[sheet.day]!.items];
            if (sheet.item === null) items.push(e);
            else items[sheet.item] = e;
            patchDay(sheet.day, { items });
            setSheet(null);
          }}
        />
      )}
    </>
  );
}
