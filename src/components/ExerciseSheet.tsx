import clsx from 'clsx';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { parseInteger, parseNumber } from '../../shared/format';
import { type ExerciseDoc, type Issue, LIMITS, rptRanges, validateExercise } from '../../shared/plan';
import { type CatalogExercise, searchCatalog } from '../../shared/exercises';
import { nameKey, toFailure } from '../../shared/program';
import type { Equipment, LoadMode, Measure, Role, Scheme } from '../../shared/types';
import { toast } from './Pill';
import { api } from '../lib/api';
import { errText, useLang, useT } from '../lib/i18n';
import { CatalogSheet } from './CatalogSheet';
import { mediaUrl, squarePhoto } from '../lib/photo';
import { fmtHMS, restDigits, restFromDigits } from '../lib/rest';
import { SecRange, TimeDigits, TimeRange } from './Clock';
import { fmtWeight, parseWeightKg, useUnits } from '../lib/units';
import { Icon, Inf } from './Icon';

/** The sheet edits text; numbers are read out of it on Done, in the person's own units. */
interface Form {
  name: string;
  subtitle: string;
  scheme: Scheme;
  measure: Measure;
  role: Role;
  sets: number;
  ranges: [string, string][];
  start: string;
  load: LoadMode;
  equipment: Equipment | null;
  step: string;
  rptMode: 'pct' | 'kg';
  rptValue: string;
  hasDrop: boolean;
  tips: string;
  photoId: string | null;
  /** The digits typed into the rest field (see lib/rest). */
  rest: string;
}


/** The two edges of a session, then the three that make its body. */
const ROLE_ROWS: Role[][] = [['warmup', 'finisher'], ['anchor', 'base', 'isolation']];
const LOADS: LoadMode[] = ['total', 'per_side', 'added', 'bodyweight'];

function Seg<V extends string>({
  value, options, onChange, label, disabled,
}: { value: V; options: { v: V; label: string; off?: boolean }[]; onChange: (v: V) => void; label: string; disabled?: boolean }) {
  return (
    <span className="seg xs-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={disabled || o.off} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </span>
  );
}

function Field({ label, note, bad, msg, children, field }: { label: string; note?: string; bad?: boolean; msg?: string; children: ReactNode; field: string }) {
  return (
    <div className={clsx('xs-f', bad && 'bad')} data-field={field}>
      <span className="xs-l">
        {label}
        {note && <i>{note}</i>}
      </span>
      {children}
      {bad && msg && <span className="xs-err">{msg}</span>}
    </div>
  );
}

export function ExerciseSheet({
  initial, isNew, names, onDone, onRemove, onClose, showIssues: showFirst,
}: {
  initial: ExerciseDoc;
  isNew: boolean;
  /** This person's earlier exercise names, for suggestions. */
  names: string[];
  onDone: (e: ExerciseDoc) => void;
  onRemove: () => void;
  onClose: () => void;
  /** Opened by the editor's Save to show what is wrong here. */
  showIssues?: boolean;
}) {
  const t = useT();
  const sys = useUnits((s) => s.sys);
  const timed = (m: Measure) => m === 's';
  // A timed target is typed like the rest: digits into an mm:ss mask (see lib/rest).
  const showRange = (m: Measure, n: number) => (timed(m) ? restDigits(n) : String(n));
  const showW = (kg: number) => fmtWeight(kg, sys);

  const [f, setF] = useState<Form>(() => ({
    name: initial.name,
    subtitle: initial.subtitle,
    scheme: initial.scheme,
    measure: initial.measure,
    role: initial.role,
    sets: initial.sets,
    ranges: initial.ranges.map((r) => [showRange(initial.measure, r[0]), showRange(initial.measure, r[1])]),
    start: initial.initialWeight === null ? '' : showW(initial.initialWeight),
    load: initial.load,
    equipment: initial.equipment,
    // A new exercise steps in round numbers of the unit it is typed in: 2.5 kg or 5 lb.
    step: isNew && sys === 'imperial' ? '5' : showW(initial.step),
    rptMode: initial.rpt?.mode ?? 'pct',
    rptValue: initial.rpt ? (initial.rpt.mode === 'kg' ? showW(initial.rpt.value) : String(initial.rpt.value)) : '10',
    hasDrop: initial.hasDrop,
    tips: initial.tips,
    photoId: initial.photoId,
    rest: restDigits(initial.rest),
  }));
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(!!showFirst);
  const [armed, setArmed] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const autoFilled = useRef<{ subtitle: string | null; equipment: Equipment | null }>({ subtitle: null, equipment: null });
  const lang = useLang((s) => s.lang);
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in');
  const bodyRef = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close(after?: () => void) {
    (document.activeElement as HTMLElement | null)?.blur();
    setPhase('out');
    setTimeout(after ?? onClose, 260);
  }

  /** Text back to numbers; anything unreadable becomes NaN so the shared rules flag it. */
  const doc = useMemo((): ExerciseDoc => {
    const rangeNum = (s: string) => (s.trim() === '' ? NaN : ((timed(f.measure) ? restFromDigits(s) : parseInteger(s)) ?? NaN));
    const weight = (s: string) => parseWeightKg(s, sys) ?? NaN;
    const want = f.scheme === 'rpt' ? f.sets : 1;
    return {
      ...initial,
      name: f.name.trim(),
      subtitle: f.subtitle.trim(),
      scheme: f.scheme,
      measure: f.scheme === 'rpt' ? 'reps' : f.measure,
      role: f.role,
      sets: f.sets,
      ranges: f.ranges.slice(0, want).map((r) => [rangeNum(r[0]), rangeNum(r[1])] as [number, number]),
      initialWeight: f.start.trim() === '' || f.load === 'bodyweight' ? null : weight(f.start),
      load: f.load,
      equipment: f.equipment,
      step: f.load === 'bodyweight' ? 0 : weight(f.step),
      rpt: f.scheme === 'rpt' ? { mode: f.rptMode, value: f.rptMode === 'kg' ? weight(f.rptValue) : (parseNumber(f.rptValue) ?? NaN) } : null,
      hasDrop: f.hasDrop,
      tips: f.tips.trim(),
      photoId: f.photoId,
      rest: restFromDigits(f.rest),
    };
  }, [f, initial, sys]);

  const issues = validateExercise(doc);
  const bad = (field: string) => shown && issues.some((i) => i.path === field || i.path.startsWith(`${field}.`));
  const msg = (field: string) => {
    const i = issues.find((x: Issue) => x.path === field || x.path.startsWith(`${field}.`));
    return i ? t.editor.issue[i.code] : undefined;
  };

  // Opened to show its problems: bring the first one into view.
  useEffect(() => {
    if (!showFirst) return;
    const first = issues[0];
    if (first) requestAnimationFrame(() => focusField(first.path.split('.')[0]!));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function focusField(field: string) {
    const el = bodyRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.querySelector<HTMLInputElement>('input, textarea')?.focus({ preventScroll: true });
  }

  function done() {
    if (issues.length) {
      setShown(true);
      focusField(issues[0]!.path.split('.')[0]!);
      return;
    }
    close(() => onDone(doc));
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const { id } = await api.uploadPhoto(await squarePhoto(file));
      set({ photoId: id });
    } catch (e) {
      toast.error(errText(t, e, t.ex.couldNotUpload));
    } finally {
      setUploading(false);
    }
  }

  function setSets(n: number) {
    const sets = Math.max(f.scheme === 'rpt' ? 2 : 1, Math.min(LIMITS.sets, n));
    if (f.scheme !== 'rpt') return set({ sets });
    // RPT: one range per set, the new ones two reps above the last.
    const ranges = [...f.ranges];
    while (ranges.length < sets) {
      const last = ranges[ranges.length - 1] ?? ['6', '8'];
      const lo = parseInteger(last[0]);
      const hi = parseInteger(last[1]);
      ranges.push([lo === null ? '' : String(lo + 2), hi === null ? '' : String(hi + 2)]);
    }
    set({ sets, ranges: ranges.slice(0, sets) });
  }

  function setScheme(scheme: Scheme) {
    if (scheme === f.scheme) return;
    if (scheme === 'double') return set({ scheme, ranges: f.ranges.slice(0, 1) });
    // To RPT: reps only, at least two sets, ranges stepping up from the first.
    const lo = parseInteger(f.ranges[0]?.[0] ?? '') ?? 4;
    const hi = parseInteger(f.ranges[0]?.[1] ?? '') ?? 6;
    const sets = Math.max(2, f.sets);
    set({
      scheme,
      measure: 'reps',
      sets,
      ranges: rptRanges([f.measure === 'reps' ? lo : 4, f.measure === 'reps' ? hi : 6], sets).map((r) => [String(r[0]), String(r[1])]),
    });
  }

  function setMeasure(measure: Measure) {
    if (measure === f.measure) return;
    // Sensible starting targets in the new unit, rather than "8–12" read as seconds.
    const preset: Record<Measure, [string, string]> = { reps: ['8', '12'], m: ['40', '40'], s: ['30', '100'] };
    set({ measure, ranges: [preset[measure]] });
  }

  function setRptMode(mode: 'pct' | 'kg') {
    if (mode === f.rptMode) return;
    set({ rptMode: mode, rptValue: mode === 'pct' ? '10' : sys === 'imperial' ? '10' : '5' });
  }

  /**
   * A lift from the catalog: its name as typed or in the app's language, the other language as the
   * subtitle when there is none yet, and what is obvious about it — the equipment, and for a new
   * exercise how it is counted (a plank in seconds, a farmer's walk in metres).
   */
  function applyCatalog(item: CatalogExercise, nameLang: 'en' | 'ru' = lang) {
    const other = nameLang === 'ru' ? 'en' : 'ru';
    // What the catalog filled in before may be replaced by the next pick; what was typed may not.
    const was = autoFilled.current;
    // The other language as the subtitle only for a Russian name: an English one needs no translation.
    const fill = nameLang === 'ru' ? item[other] : '';
    const subtitle = !f.subtitle.trim() || f.subtitle === was.subtitle ? fill : f.subtitle;
    const equipment = f.equipment === null || f.equipment === was.equipment ? (item.equipment ?? null) : f.equipment;
    autoFilled.current = { subtitle, equipment };
    set({ name: item[nameLang], subtitle, equipment });
    if (isNew && item.measure && f.scheme === 'double' && item.measure !== f.measure) setMeasure(item.measure);
    setSuggestOpen(false);
  }

  // This person's own names first — they are what they train — then the catalog, in whichever
  // language the typing matched.
  const q = nameKey(f.name);
  const own = q.length < 1 ? [] : names.filter((n) => nameKey(n).includes(q) && nameKey(n) !== q).slice(0, 3);
  const seen = new Set(own.map(nameKey));
  const fromCatalog = searchCatalog(f.name, 8)
    .filter(({ item, lang: l }) => !seen.has(nameKey(item[l])) && nameKey(item[l]) !== q)
    .slice(0, 6 - own.length);
  const wUnit = t.fmt.weightUnit;
  const setRange = (i: number, side: 0 | 1, v: string) => {
    const ranges = f.ranges.map((r) => [...r] as [string, string]);
    while (ranges.length <= i) ranges.push(['', '']);
    ranges[i]![side] = v;
    set({ ranges });
  };
  const roleButton = (r: Role) => (
    <button key={r} type="button" role="radio" aria-checked={f.role === r} onClick={() => set({ role: r })}>
      {t.card.role[r]}
    </button>
  );
  /** A set with no target: 0–0 on the wire, ∞ on screen. */
  const failing = (i: number) => {
    const r = f.ranges[i];
    return !!r && toFailure([parseInteger(r[0]) ?? -1, parseInteger(r[1]) ?? -1]);
  };
  const setFailure = (i: number, on: boolean) => {
    const ranges = f.ranges.map((r) => [...r] as [string, string]);
    while (ranges.length <= i) ranges.push(['', '']);
    // Switched off: back to a sensible window — for RPT, this set's place in the ladder.
    ranges[i] = on ? ['0', '0'] : f.scheme === 'rpt' ? [String(4 + 2 * i), String(6 + 2 * i)] : ['8', '12'];
    set({ ranges });
  };
  const rangeInput = (i: number, side: 0 | 1, label: string) =>
    timed(f.measure) ? (
      <TimeField digits={f.ranges[i]?.[side] ?? ''} label={label} onChange={(v) => setRange(i, side, v)} />
    ) : (
    <input
      className="xs-in xs-num"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      value={f.ranges[i]?.[side] ?? ''}
      aria-label={label}
      onChange={(e) => setRange(i, side, e.target.value.replace(/\D/g, ''))}
    />
  );

  // On the body, not inside the card: a card isolates its own stacking, and the page's header and
  // action bar would paint over anything opened from within it.
  return createPortal(
    <>
    {/* On a monitor the sheet is a drawer and the plan shows beside it: dimmed and grained like
        behind the value sheet, and a click on it closes the drawer as Escape does. */}
    <button type="button" className="xs-scrim" data-phase={phase} aria-label={t.common.close} tabIndex={-1} onClick={() => close()} />
    <div className="xs-layer" data-phase={phase} onAnimationEnd={() => phase === 'in' && setPhase('open')}>
      <div className="xs" role="dialog" aria-modal="true" aria-label={isNew ? t.ex.addTitle : t.ex.editTitle}>
        <div className="xs-hd">
          <p className="disp">{isNew ? t.ex.addTitle : t.ex.editTitle}</p>
          <button type="button" className="xs-x" aria-label={t.common.close} onClick={() => close()}>
            <Icon name="close" />
          </button>
        </div>

        <div className="xs-body" ref={bodyRef}>
          <h3 className="xs-h">{t.ex.main}</h3>
          <Field label={t.ex.name} bad={bad('name')} msg={msg('name')} field="name">
            <span className="xs-name">
              <input
                className="xs-in"
                value={f.name}
                maxLength={LIMITS.name}
                placeholder={t.ex.namePh}
                autoComplete="off"
                autoCapitalize="sentences"
                enterKeyHint="next"
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                onChange={(e) => {
                  set({ name: e.target.value });
                  setSuggestOpen(true);
                }}
              />
              <button type="button" className="xs-pick" aria-label={t.ex.catalog} title={t.ex.catalog} onClick={() => setCatalogOpen(true)}>
                <Icon name="list" />
              </button>
            </span>
            {suggestOpen && own.length + fromCatalog.length > 0 && (
              <ul className="xs-sug">
                {own.map((n) => (
                  <li key={n}>
                    <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => (set({ name: n }), setSuggestOpen(false))}>
                      {n}
                    </button>
                  </li>
                ))}
                {fromCatalog.map(({ item, lang: l }) => (
                  <li key={item.en}>
                    <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => applyCatalog(item, l)}>
                      {item[l]}
                      {lang === 'ru' && l === 'ru' && <i>{item.en}</i>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Field>
          <Field label={t.ex.subtitle} note={t.editor.optional} bad={bad('subtitle')} msg={msg('subtitle')} field="subtitle">
            <input className="xs-in" value={f.subtitle} maxLength={LIMITS.subtitle} placeholder={t.ex.subtitlePh} onChange={(e) => set({ subtitle: e.target.value })} />
          </Field>
          <Field label={t.ex.type} field="scheme">
            <Seg value={f.scheme} label={t.ex.type} onChange={setScheme} options={[{ v: 'double', label: t.ex.double }, { v: 'rpt', label: t.ex.rpt }]} />
          </Field>
          <Field label={t.ex.counts} field="measure">
            <Seg
              value={f.scheme === 'rpt' ? 'reps' : f.measure}
              label={t.ex.counts}
              disabled={f.scheme === 'rpt'}
              onChange={setMeasure}
              options={[{ v: 'reps', label: t.ex.reps }, { v: 'm', label: t.ex.metres }, { v: 's', label: t.ex.time }]}
            />
          </Field>
          <Field label={t.ex.role} field="role">
            {/* Two rows, not one wrapping strip: the two edges of a session on top, the three
                that make its body underneath, with the plainest of them narrowest. */}
            <div className="xs-roles" role="radiogroup" aria-label={t.ex.role}>
              <span className="r2">{(ROLE_ROWS[0] ?? []).map(roleButton)}</span>
              <span className="r3">{(ROLE_ROWS[1] ?? []).map(roleButton)}</span>
            </div>
          </Field>
          <Field label={t.ex.sets} bad={bad('sets')} msg={msg('sets')} field="sets">
            <span className="xs-step">
              <button type="button" aria-label={t.ex.fewer} onClick={() => setSets(f.sets - 1)}>
                <Icon name="minus" />
              </button>
              <b className="disp">{f.sets}</b>
              <button type="button" aria-label={t.ex.more_} onClick={() => setSets(f.sets + 1)}>
                <Icon name="plus" />
              </button>
            </span>
          </Field>
          <Field label={t.ex.range} bad={bad('ranges')} msg={msg('ranges')} field="ranges">
            {(f.scheme === 'rpt' ? Array.from({ length: f.sets }, (_, i) => i) : [0]).map((i) => (
              <span key={i} className="xs-range">
                {f.scheme === 'rpt' && <span className="xs-rl">{t.ex.rangeSet(i + 1)}</span>}
                {failing(i) ? (
                  <span className="xs-inf disp" role="img" aria-label={t.ex.failure}>
                    <Icon name="inf" />
                  </span>
                ) : (
                  <>
                    {rangeInput(i, 0, `${t.ex.range} ${t.ex.from}`)}
                    <span aria-hidden="true">–</span>
                    {rangeInput(i, 1, `${t.ex.range} ${t.ex.to}`)}
                    <span className="xs-u">{f.measure === 'm' ? t.unit.m : f.measure === 'reps' ? t.ex.reps.toLowerCase() : ''}</span>
                  </>
                )}
                {/* Reps only: a carry or a hold is measured, not taken to failure. */}
                {f.measure === 'reps' && (
                  <button type="button" role="switch" aria-checked={failing(i)} className="xs-check xs-mini" onClick={() => setFailure(i, !failing(i))}>
                    <span className="xs-box" aria-hidden="true">
                      {failing(i) && <Icon name="check" />}
                    </span>
                    <span>{t.ex.failure}</span>
                  </button>
                )}
              </span>
            ))}
          </Field>
          <Field label={t.ex.load} field="load">
            <Seg value={f.load} label={t.ex.load} onChange={(load) => set({ load })} options={LOADS.map((l) => ({ v: l, label: t.ex.loads[l] }))} />
          </Field>
          {/* Two optional numbers, side by side: both are small, and neither deserves a line. */}
          <div className="xs-two">
            {f.load !== 'bodyweight' && (
              <Field label={t.ex.startWeight} note={t.editor.optional} bad={bad('initialWeight')} msg={msg('initialWeight')} field="initialWeight">
                <span className="xs-unit">
                  <input
                    className="xs-in xs-num"
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={6}
                    value={f.start}
                    placeholder={t.ex.startWeightPh}
                    onChange={(e) => set({ start: e.target.value.replace(/[^\d.,]/g, '') })}
                  />
                  <span className="xs-u">{f.load === 'per_side' ? t.fmt.loadUnit('per_side') : wUnit}</span>
                </span>
              </Field>
            )}
            {/* No "optional" note: an empty clock says it, and the label is long enough already. */}
            <Field label={t.ex.rest} field="rest">
              <TimeField digits={f.rest} label={t.ex.rest} onChange={(rest) => set({ rest })} />
            </Field>
          </div>

          <h3 className="xs-h">{t.ex.more}</h3>
          <Field label={t.ex.equipment} field="equipment">
            {/* Optional, so no "none" button: tapping the chosen one again clears it. */}
            <Seg
              value={f.equipment ?? ('' as Equipment)}
              label={t.ex.equipment}
              onChange={(v) => set({ equipment: f.equipment === v ? null : v })}
              options={[{ v: 'plates', label: t.ex.plates }, { v: 'cable', label: t.ex.cable }, { v: 'dumbbells', label: t.ex.dumbbells }]}
            />
          </Field>
          {f.load !== 'bodyweight' && (
            <Field label={t.ex.step} bad={bad('step')} msg={msg('step')} field="step">
              <span className="xs-unit">
                <input
                  className="xs-in xs-num"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={5}
                  value={f.step}
                  onChange={(e) => set({ step: e.target.value.replace(/[^\d.,]/g, '') })}
                />
                <span className="xs-u">{wUnit}</span>
              </span>
            </Field>
          )}
          {/* Only RPT backs off, so only RPT shows the field. */}
          {f.scheme === 'rpt' && (
            <Field label={t.ex.backoff} bad={bad('rpt')} msg={msg('rpt')} field="rpt">
              <span className="xs-unit">
                <input
                  className="xs-in xs-num"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={5}
                  value={f.rptValue}
                  placeholder="—"
                  aria-label={t.ex.backoff}
                  onChange={(e) => set({ rptValue: e.target.value.replace(/[^\d.,]/g, '') })}
                />
                <Seg value={f.rptMode} label={t.ex.backoff} onChange={setRptMode} options={[{ v: 'pct', label: t.ex.pct }, { v: 'kg', label: wUnit }]} />
              </span>
            </Field>
          )}
          <button type="button" role="switch" aria-checked={f.hasDrop} className="xs-check" data-field="hasDrop" onClick={() => set({ hasDrop: !f.hasDrop })}>
            <span className="xs-box" aria-hidden="true">
              {f.hasDrop && <Icon name="check" />}
            </span>
            <span>
              {t.ex.drop}
              <i>{t.ex.dropHint}</i>
            </span>
          </button>

          <h3 className="xs-h">{t.ex.info}</h3>
          <Field label={t.ex.photo} note={t.editor.optional} field="photo">
            {f.photoId && <img className="xs-photo" src={mediaUrl(f.photoId)} alt={t.ex.photoAlt(f.name || t.ex.editTitle)} />}
            <span className="xs-photo-acts">
              <button type="button" className="btn-line" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? t.ex.uploading : f.photoId ? t.ex.replacePhoto : t.ex.addPhoto}
              </button>
              {f.photoId && !uploading && (
                <button type="button" className="btn-line" onClick={() => set({ photoId: null })}>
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
          </Field>
          <Field label={t.ex.tips} note={t.editor.optional} bad={bad('tips')} msg={msg('tips')} field="tips">
            <textarea className="xs-in xs-ta" rows={3} maxLength={LIMITS.tips} value={f.tips} placeholder={t.ex.tipsPh} onChange={(e) => set({ tips: e.target.value })} />
          </Field>

          {!isNew && (
            <button
              type="button"
              className={armed ? 'btn-line danger xs-rm' : 'btn-line xs-rm'}
              onClick={() => (armed ? close(onRemove) : setArmed(true))}
            >
              {armed ? t.ex.tapRemove : t.ex.remove}
            </button>
          )}
        </div>

        <div className="xs-ft">
          <button type="button" className={clsx('btn-go disp', issues.length > 0 && 'dim')} onClick={done}>
            {t.ex.done}
          </button>
        </div>
      </div>
    </div>
    {catalogOpen && <CatalogSheet onPick={(item) => applyCatalog(item)} onClose={() => setCatalogOpen(false)} />}
    </>,
    document.body,
  );
}

/** "3 × 8–12", "3 × RPT", "2 × 40 m", "3 × 0:30–1:00": the line under a name in the editor. */
export function prescription(
  e: Pick<ExerciseDoc, 'scheme' | 'sets' | 'measure'> & { ranges: readonly (readonly [number, number])[] },
  metres: string,
  hms: { h: string; m: string; s: string },
): string {
  if (e.scheme === 'rpt') return `${e.sets} × RPT`;
  const [lo, hi] = e.ranges[0] ?? [0, 0];
  if (toFailure([lo, hi])) return `${e.sets} × ∞`;
  if (e.measure === 's') return `${e.sets} × ${lo === hi ? fmtHMS(hi, hms) : `${fmtHMS(lo, hms)} – ${fmtHMS(hi, hms)}`}`;
  const span = lo === hi ? `${hi}` : `${lo}–${hi}`;
  return `${e.sets} × ${span}${e.measure === 'm' ? ` ${metres}` : ''}`;
}

/** The prescription as shown on screen: a timed exercise's seconds unit a step smaller than the
 *  numbers, as everywhere a length of time is written. Fragments, to sit inside any line. */
export function Prescription({ e, secs }: { e: Parameters<typeof prescription>[0]; secs?: boolean }) {
  const t = useT();
  const [lo, hi] = e.ranges[0] ?? [0, 0];
  if (e.scheme !== 'rpt' && toFailure([lo, hi])) {
    return (
      <>
        {e.sets} × <Inf />
      </>
    );
  }
  if (e.measure !== 's' || e.scheme === 'rpt') return <>{prescription(e, t.unit.m, t.unit.hms)}</>;
  // `secs`: inside a workout, where time is plain seconds (90–120s).
  return (
    <>
      {e.sets} × {secs ? <SecRange lo={lo} hi={hi} /> : <TimeRange lo={lo} hi={hi} />}
    </>
  );
}

/** A length of time as mm:ss — the rest, a timed target. A number pad on a phone (a time picker
 *  there is a clock of the day, with AM/PM — not a length); digits fill from the right and
 *  Backspace takes the last one back. */
function TimeField({ digits, label, onChange }: { digits: string; label: string; onChange: (d: string) => void }) {
  // The field keeps the typed digits, unseen; the time is drawn over it in the app's one format
  // (15m00s), since a native field cannot set its own letters smaller.
  return (
    <span className={digits ? 'xs-tf' : 'xs-tf ph'}>
      <input
        className="xs-in xs-time"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        aria-label={label}
        value={digits}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 4))}
        onBlur={() => {
          const tidy = restDigits(restFromDigits(digits));
          if (tidy !== digits) onChange(tidy);
        }}
      />
      <span className="xs-tf-v" aria-hidden="true">
        <TimeDigits digits={digits} />
      </span>
    </span>
  );
}
