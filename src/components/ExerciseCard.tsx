import clsx from 'clsx';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { parseInteger, parseNumber } from '../../shared/format';
import { hasDropSet, rangeFor, setsFor } from '../../shared/program';
import {
  defaultWeight, dropWeight, evaluateSet, roundTo, type SetStatus, setWeights, suggest, type Suggestion, usesWeight,
} from '../../shared/progression';
import type { ExerciseDef, ExerciseLog, FeelingMark, SaveExerciseBody } from '../../shared/types';
import type { CardDraft } from '../lib/draft';
import { fmtWeight, parseWeightKg, type UnitSystem, useUnits } from '../lib/units';
import { type T, tNow, useT } from '../lib/i18n';
import { Icon } from './Icon';

// ---------------------------------------------------------------- draft <-> body

export function freshDraft(def: ExerciseDef, last: ExerciseLog | null, deload: boolean, sys: UnitSystem): CardDraft {
  const s = suggest(def, last, { deload });
  const w = defaultWeight(s, last);
  return {
    weight: w === null ? '' : fmtWeight(w, sys),
    sets: Array.from({ length: setsFor(def, deload) }, () => ''),
    feeling: null,
    dropReps: '',
    dirty: false,
    savedAt: null,
  };
}

export function draftFromLog(def: ExerciseDef, log: ExerciseLog, deload: boolean, sys: UnitSystem): CardDraft {
  const n = setsFor(def, deload);
  const byIdx = new Map(log.sets.map((s) => [s.idx, s]));
  return {
    weight: log.weight === null ? '' : fmtWeight(log.weight, sys),
    sets: Array.from({ length: n }, (_, i) => {
      const s = byIdx.get(i);
      const v = def.scheme === 'distance' ? s?.distance : s?.reps;
      return v === null || v === undefined ? '' : String(v);
    }),
    feeling: log.feeling === 'normal' ? null : log.feeling,
    dropReps: log.dropReps === null ? '' : String(log.dropReps),
    dirty: false,
    savedAt: log.savedAt,
  };
}

export type BuildResult = { empty: true } | { empty: false; error: string } | { empty: false; error: null; body: SaveExerciseBody };

/** Validates a card and turns it into the request body. Empty cards are skipped, not saved. */
export function buildBody(def: ExerciseDef, d: CardDraft, deload: boolean, sys: UnitSystem): BuildResult {
  const n = setsFor(def, deload);
  const raw = d.sets.slice(0, n);
  const values = raw.map((t) => (t.trim() === '' ? null : def.scheme === 'distance' ? parseNumber(t) : parseInteger(t)));
  const drop = d.dropReps.trim() === '' ? null : parseInteger(d.dropReps);
  // Built in a save handler, not a render: the language is read as it is right now.
  const t = tNow().card;
  if (!raw.some((t) => t.trim() !== '') && d.dropReps.trim() === '') return { empty: true };
  if (values.some((v, i) => v === null && (raw[i] ?? '').trim() !== '')) {
    return { empty: false, error: def.scheme === 'distance' ? t.errDistance : t.errReps };
  }
  if (d.dropReps.trim() !== '' && drop === null) return { empty: false, error: t.errDrop };

  let weight: number | null = null;
  if (usesWeight(def)) {
    if (d.weight.trim() === '') {
      if (def.scheme !== 'distance') return { empty: false, error: t.errNoWeight };
    } else {
      weight = parseWeightKg(d.weight, sys);
      if (weight === null) return { empty: false, error: t.errWeight };
    }
  }
  const weights = setWeights(def, weight, deload);
  return {
    empty: false,
    error: null,
    body: {
      weight,
      feeling: d.feeling ?? 'normal',
      dropReps: hasDropSet(def, deload) ? drop : null,
      dropWeight: hasDropSet(def, deload) && drop !== null ? dropWeight(def, weight) : null,
      sets: values.map((v, idx) => ({
        idx,
        weight: weights[idx] ?? null,
        reps: def.scheme === 'distance' ? null : v,
        distance: def.scheme === 'distance' ? v : null,
      })),
    },
  };
}

// ---------------------------------------------------------------- pieces

// Weight is a number of kilograms and nothing more. "Added", "bodyweight" and the rest are
// facts about one program, not about the app: a plan editor will only ever set a start weight.
function unitOf(t: T, def: ExerciseDef): string {
  return t.fmt.loadUnit(def.load);
}

/** The prescription: how many sets of what. The sub-line names the kind of exercise —
 *  never the program's own arithmetic, which a sparse plan editor could not fill in. */
function schemeText(t: T, def: ExerciseDef, deload: boolean): { main: string; sub: string } {
  const n = setsFor(def, deload);
  const sub = deload ? t.card.deload : t.card.role[def.role];
  // The prescription itself is the program's, so "RPT" and the numbers stay as written.
  if (def.scheme === 'rpt') return { main: `${n} × RPT`, sub };
  if (def.scheme === 'distance') return { main: `${n} × ${def.targetDistance ?? 40} ${t.unit.m}`, sub };
  const [lo, hi] = rangeFor(def, 0);
  return { main: `${n} × ${lo}–${hi}`, sub };
}

/** A weight with the unit kept quiet, so the number reads at a glance. */
function Kg({ value }: { value: number }) {
  const t = useT();
  return (
    <>
      {t.fmt.weightNum(value)}
      <i>{t.fmt.weightUnit}</i>
    </>
  );
}

function WeightBox({
  def, value, invalid, onChange,
}: { def: ExerciseDef; value: string; invalid: boolean; onChange: (v: string) => void }) {
  const t = useT();
  if (!usesWeight(def)) {
    return (
      <div className="wbox static">
        <span>{t.card.bodyweight}</span>
      </div>
    );
  }
  // The step is in kilograms, so the stored weight stays clean; in imperial the same kg step is
  // shown converted. Everything in the box is read and written in the active unit.
  const sys = useUnits((s) => s.sys);
  const step = def.step || 1;
  const bump = (dir: 1 | -1) => {
    const cur = parseWeightKg(value, sys);
    const base = cur ?? (dir > 0 ? 0 : step);
    onChange(fmtWeight(Math.max(0, roundTo(base + dir * step, step)), sys));
  };
  return (
    <div className={clsx('wbox', invalid && 'invalid')}>
      <button type="button" className="stp" aria-label={t.card.minus(fmtWeight(step, sys), t.fmt.weightUnit)} onClick={() => bump(-1)}>
        <Icon name="minus" />
      </button>
      <label className="wv">
        <input
          className="w-in disp"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="—"
          // Only as wide as what is in it, so the number stays on the box's centre line.
          size={Math.max(2, value.length)}
          value={value}
          aria-label={t.card.weightAria(def.nameEn, unitOf(t, def))}
          aria-invalid={invalid || undefined}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
          onBlur={() => {
            const v = parseWeightKg(value, sys);
            if (v !== null) onChange(fmtWeight(v, sys));
          }}
        />
        <span className="u">{unitOf(t, def)}</span>
      </label>
      <button type="button" className="stp" aria-label={t.card.plus(fmtWeight(step, sys), t.fmt.weightUnit)} onClick={() => bump(1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** The progression line: what changed against last time, or what the program says to do next. */
function ProgressLine({
  def, suggestion, lastWeight, current, deload, onApply,
}: {
  def: ExerciseDef;
  suggestion: Suggestion;
  lastWeight: number | null;
  current: number | null;
  deload: boolean;
  onApply: (w: number) => void;
}) {
  const t = useT();
  if (deload) {
    return (
      <div className="flag">
        <span className="note">{t.card.deloadNote(def.hasDrop)}</span>
      </div>
    );
  }
  if (usesWeight(def) && lastWeight !== null && current !== null && current !== lastWeight) {
    const up = current > lastWeight;
    return (
      <div className="flag" aria-live="polite">
        <span className={up ? 'up' : 'down'}>
          <Icon name="up" />
          {up ? t.card.weightUp : t.card.weightDown} · {t.fmt.weightNum(lastWeight)} → {t.fmt.weightNum(current)}
        </span>
      </div>
    );
  }
  let body;
  switch (suggestion.kind) {
    case 'go_up':
      body = (
        <button type="button" className="hint" onClick={() => onApply(suggestion.weight)}>
          <Icon name="goup" />
          {t.card.goUp} → {t.fmt.weightNum(suggestion.weight)}
          <span className="why">
            {suggestion.why === 'both' ? t.card.whyBoth : suggestion.why === 'light' ? t.card.whyLight : t.card.whyTopped}
          </span>
        </button>
      );
      break;
    case 'too_heavy':
      body = (
        <button type="button" className="hint" onClick={() => onApply(suggestion.weight)}>
          <Icon name="low" />
          {t.card.dropTo} {t.fmt.weightNum(suggestion.weight)}
          <span className="why">{t.card.fellShort}</span>
        </button>
      );
      break;
    case 'hold':
      body = <span className="hold">{suggestion.why === 'heavy' ? t.card.holdHeavy : t.card.holdReps}</span>;
      break;
    case 'harder':
      body = <span className="note">{t.card.harder}</span>;
      break;
    default:
      body = (
        <span className="note">
          {usesWeight(def)
            ? def.initialWeight !== null
              ? t.card.firstProgram(t.fmt.weightNum(def.initialWeight))
              : t.card.firstFind
            : t.card.first}
        </span>
      );
  }
  return (
    <div className="flag" aria-live="polite">
      {body}
    </div>
  );
}

function Mark({ status }: { status: SetStatus | null }) {
  return (
    <span className="mk" aria-hidden="true">
      {status === 'top' && <Icon name="check" />}
      {status === 'low' && <Icon name="low" />}
    </span>
  );
}

const statusText = (t: T, s: SetStatus | null) => (s === 'top' ? t.card.top : s === 'low' ? t.card.low : '');

function RepInput({
  def, idx, value, onChange, className,
}: { def: ExerciseDef; idx: number; value: string; onChange: (v: string) => void; className?: string }) {
  const t = useT();
  const [lo, hi] = rangeFor(def, idx);
  const distance = def.scheme === 'distance';
  const status = evaluateSet(def, idx, distance ? parseNumber(value) : parseInteger(value));
  return (
    <input
      className={clsx('rin', className)}
      inputMode="numeric"
      enterKeyHint="next"
      autoComplete="off"
      maxLength={distance ? 4 : 3}
      placeholder={String(hi)}
      value={value}
      aria-label={
        distance
          ? t.card.walkAria(def.nameEn, idx + 1, hi, statusText(t, status))
          : t.card.setAria(def.nameEn, idx + 1, lo, hi, statusText(t, status))
      }
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  );
}

function FeelingButtons({ value, onChange }: { value: FeelingMark | null; onChange: (f: FeelingMark | null) => void }) {
  const t = useT();
  return (
    <>
      {(['light', 'heavy'] as const).map((f) => (
        <button
          key={f}
          type="button"
          className="f"
          data-f={f}
          role="radio"
          aria-checked={value === f}
          onClick={() => onChange(value === f ? null : f)}
        >
          <span className="g tile" />
          <b>{f === 'light' ? t.card.light : t.card.heavy}</b>
        </button>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- card

export interface CardProps {
  def: ExerciseDef;
  draft: CardDraft;
  last: ExerciseLog | null;
  deload: boolean;
  variant: 'full' | 'compact';
  error: string | null;
  onChange: (patch: Partial<CardDraft>) => void;
}

export function ExerciseCard({ def, draft, last, deload, variant, error, onChange }: CardProps) {
  const [copied, setCopied] = useState(false);
  const lastTap = useRef(0);
  const t = useT();
  const sys = useUnits((s) => s.sys);
  const suggestion = suggest(def, last, { deload });
  const n = setsFor(def, deload);
  const weight = parseWeightKg(draft.weight, sys);
  const weights = setWeights(def, weight, deload);
  const weightInvalid = draft.weight.trim() !== '' && weight === null;
  const scheme = schemeText(t, def, deload);
  const drop = hasDropSet(def, deload);
  const showWm = variant === 'full' && (def.role === 'anchor' || def.role === 'base');

  const setValue = (i: number, v: string) => {
    const sets = [...draft.sets];
    while (sets.length < n) sets.push('');
    sets[i] = v;
    onChange({ sets });
  };

  async function copy() {
    try {
      await navigator.clipboard.writeText(def.nameEn);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      toast.error(t.card.copyFailed);
    }
  }

  /** Double-tap the name to copy it. Counted by hand: dblclick is unreliable under a
   *  touch keyboard, and a real button here stole room from the name. */
  function tapName() {
    const now = Date.now();
    if (now - lastTap.current < 400) {
      lastTap.current = 0;
      void copy();
    } else {
      lastTap.current = now;
    }
  }

  const feeling = <FeelingButtons value={draft.feeling} onChange={(f) => onChange({ feeling: f })} />;

  return (
    <article
      className={clsx('card', variant, `role-${def.role}`, showWm && 'has-wm', def.role === 'finisher' && 'finisher')}
      aria-label={`${def.slot}. ${def.nameEn}`}
    >
      {showWm && (
        <span className="wm tile" aria-hidden="true">
          {def.slot.replace(/\D/g, '')}
        </span>
      )}
      <header className="c-hd">
        <span className="c-no disp">{def.slot}</span>
        <div className="c-name" data-copied={copied || undefined} onPointerUp={tapName} title={t.card.tapToCopy}>
          <h2 className="c-en disp">
            {def.nameEn}
            <i className="copied" aria-hidden="true">
              <Icon name="check" />
            </i>
          </h2>
          <p className="c-ru" lang="ru">
            {def.nameRu}
          </p>
          <span className="sr-only" aria-live="polite">
            {copied ? t.card.copied : ''}
          </span>
        </div>
      </header>

      <div className="load">
        <WeightBox def={def} value={draft.weight} invalid={weightInvalid} onChange={(v) => onChange({ weight: v })} />
        <div className="sbox">
          <b className="sch disp">{scheme.main}</b>
          <span>{scheme.sub}</span>
        </div>
      </div>
      {weightInvalid && <p className="field-error">{t.card.errWeight}</p>}

      <ProgressLine
        def={def}
        suggestion={suggestion}
        lastWeight={last?.weight ?? null}
        current={weight}
        deload={deload}
        onApply={(w) => onChange({ weight: fmtWeight(w, sys) })}
      />

      {def.scheme === 'rpt' ? (
        <>
          <ol className="sets">
            {Array.from({ length: n }, (_, i) => {
              const v = draft.sets[i] ?? '';
              const status = evaluateSet(def, i, parseInteger(v));
              const [lo, hi] = rangeFor(def, i);
              const w = weights[i];
              return (
                <li key={i} className={clsx('set', status)}>
                  <span className="sn">{i + 1}</span>
                  <span className="sw disp">{w === null || w === undefined ? '—' : <Kg value={w} />}</span>
                  <span className="sr num">
                    {lo}–{hi}
                  </span>
                  <RepInput def={def} idx={i} value={v} onChange={(val) => setValue(i, val)} />
                  <Mark status={status} />
                </li>
              );
            })}
          </ol>
          <div className="feel" role="radiogroup" aria-label={t.card.feeling}>
            {feeling}
          </div>
        </>
      ) : variant === 'compact' ? (
        <div className="cells" style={{ ['--n' as string]: n }}>
          {Array.from({ length: n }, (_, i) => {
            const v = draft.sets[i] ?? '';
            const status = evaluateSet(def, i, def.scheme === 'distance' ? parseNumber(v) : parseInteger(v));
            return (
              <div key={i} className={clsx('cell', status)}>
                <RepInput def={def} idx={i} value={v} onChange={(val) => setValue(i, val)} />
                <Mark status={status} />
              </div>
            );
          })}
          <span className="sep" aria-hidden="true" />
          <span className="fgrp" role="radiogroup" aria-label={t.card.feeling}>
            {feeling}
          </span>
        </div>
      ) : (
        <>
          <div className="cells no-feel" style={{ ['--n' as string]: n }}>
            {Array.from({ length: n }, (_, i) => {
              const v = draft.sets[i] ?? '';
              const status = evaluateSet(def, i, def.scheme === 'distance' ? parseNumber(v) : parseInteger(v));
              return (
                <div key={i} className={clsx('cell', status)}>
                  <RepInput def={def} idx={i} value={v} onChange={(val) => setValue(i, val)} />
                  <Mark status={status} />
                  {def.scheme === 'distance' && <span className="unit">{t.unit.m}</span>}
                </div>
              );
            })}
          </div>
          <div className="feel" role="radiogroup" aria-label={t.card.feeling}>
            {feeling}
          </div>
        </>
      )}

      {drop && (
        <div className="dropset">
          <span className="dl">
            <Icon name="drop" />
            {t.card.drop}
            <span className="dw disp">{weight === null ? '—' : <Kg value={dropWeight(def, weight) ?? 0} />}</span>
          </span>
          <span className="dt">
            {t.card.toFailure[0]}
            <br />
            {t.card.toFailure[1]}
          </span>
          <input
            className="rin"
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            maxLength={3}
            // What you managed last time, so the field says what it is asking for.
            placeholder={last?.dropReps === null || last?.dropReps === undefined ? '' : String(last.dropReps)}
            value={draft.dropReps}
            aria-label={t.card.dropAria(def.nameEn)}
            onChange={(e) => onChange({ dropReps: e.target.value.replace(/\D/g, '') })}
          />
        </div>
      )}

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
