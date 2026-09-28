import clsx from 'clsx';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { fmtKg, parseInteger, parseNumber } from '../../shared/format';
import { hasDropSet, rangeFor, setsFor } from '../../shared/program';
import {
  defaultWeight, dropWeight, evaluateSet, roundTo, type SetStatus, setWeights, suggest, type Suggestion, usesWeight,
} from '../../shared/progression';
import type { ExerciseDef, ExerciseLog, Feeling, SaveExerciseBody } from '../../shared/types';
import type { CardDraft } from '../lib/draft';
import { Icon } from './Icon';

// ---------------------------------------------------------------- draft <-> body

export function freshDraft(def: ExerciseDef, last: ExerciseLog | null, deload: boolean): CardDraft {
  const s = suggest(def, last, { deload });
  const w = defaultWeight(s, last);
  return {
    weight: w === null ? '' : fmtKg(w),
    sets: Array.from({ length: setsFor(def, deload) }, () => ''),
    feeling: null,
    dropReps: '',
    dirty: false,
    savedAt: null,
  };
}

export function draftFromLog(def: ExerciseDef, log: ExerciseLog, deload: boolean): CardDraft {
  const n = setsFor(def, deload);
  const byIdx = new Map(log.sets.map((s) => [s.idx, s]));
  return {
    weight: log.weight === null ? '' : fmtKg(log.weight),
    sets: Array.from({ length: n }, (_, i) => {
      const s = byIdx.get(i);
      const v = def.scheme === 'distance' ? s?.distance : s?.reps;
      return v === null || v === undefined ? '' : String(v);
    }),
    feeling: log.feeling,
    dropReps: log.dropReps === null ? '' : String(log.dropReps),
    dirty: false,
    savedAt: log.savedAt,
  };
}

export type BuildResult = { empty: true } | { empty: false; error: string } | { empty: false; error: null; body: SaveExerciseBody };

/** Validates a card and turns it into the request body. Empty cards are skipped, not saved. */
export function buildBody(def: ExerciseDef, d: CardDraft, deload: boolean): BuildResult {
  const n = setsFor(def, deload);
  const raw = d.sets.slice(0, n);
  const values = raw.map((t) => (t.trim() === '' ? null : def.scheme === 'distance' ? parseNumber(t) : parseInteger(t)));
  const drop = d.dropReps.trim() === '' ? null : parseInteger(d.dropReps);
  if (!raw.some((t) => t.trim() !== '') && d.dropReps.trim() === '') return { empty: true };
  if (values.some((v, i) => v === null && (raw[i] ?? '').trim() !== '')) {
    return { empty: false, error: def.scheme === 'distance' ? 'Distance must be a number of metres' : 'Reps must be whole numbers' };
  }
  if (d.dropReps.trim() !== '' && drop === null) return { empty: false, error: 'Drop set reps must be a whole number' };

  let weight: number | null = null;
  if (usesWeight(def)) {
    if (d.weight.trim() === '') {
      if (def.scheme !== 'distance') return { empty: false, error: 'Enter the weight you used' };
    } else {
      weight = parseNumber(d.weight);
      if (weight === null) return { empty: false, error: 'Weight must be a number, like 62.5' };
    }
  }
  const weights = setWeights(def, weight, deload);
  return {
    empty: false,
    error: null,
    body: {
      weight,
      feeling: d.feeling,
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
function unitOf(def: ExerciseDef): string {
  return def.load === 'per_side' ? 'kg / side' : 'kg';
}

const ROLE: Record<ExerciseDef['role'], string> = {
  anchor: 'Anchor',
  base: 'Base',
  second: 'Second base',
  isolation: 'Isolation',
  finisher: 'Finisher',
};

/** The prescription: how many sets of what. The sub-line names the kind of exercise —
 *  never the program's own arithmetic, which a sparse plan editor could not fill in. */
function schemeText(def: ExerciseDef, deload: boolean): { main: string; sub: string } {
  const n = setsFor(def, deload);
  const sub = deload ? 'Deload' : ROLE[def.role];
  if (def.scheme === 'rpt') return { main: `${n} × RPT`, sub };
  if (def.scheme === 'distance') return { main: `${n} × ${def.targetDistance ?? 40} m`, sub };
  const [lo, hi] = rangeFor(def, 0);
  return { main: `${n} × ${lo}–${hi}`, sub };
}

/** A weight with the unit kept quiet, so the number reads at a glance. */
function Kg({ value }: { value: number }) {
  return (
    <>
      {fmtKg(value)}
      <i>kg</i>
    </>
  );
}

function WeightBox({
  def, value, invalid, onChange,
}: { def: ExerciseDef; value: string; invalid: boolean; onChange: (v: string) => void }) {
  if (!usesWeight(def)) {
    return (
      <div className="wbox static">
        <span>Bodyweight</span>
      </div>
    );
  }
  const step = def.step || 1;
  const bump = (dir: 1 | -1) => {
    const cur = parseNumber(value);
    const base = cur ?? (dir > 0 ? 0 : step);
    onChange(fmtKg(Math.max(0, roundTo(base + dir * step, step))));
  };
  return (
    <div className={clsx('wbox', invalid && 'invalid')}>
      <button type="button" className="stp" aria-label={`Minus ${fmtKg(step)} kg`} onClick={() => bump(-1)}>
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
          aria-label={`${def.nameEn} weight, ${unitOf(def)}`}
          aria-invalid={invalid || undefined}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
          onBlur={() => {
            const v = parseNumber(value);
            if (v !== null) onChange(fmtKg(v));
          }}
        />
        <span className="u">{unitOf(def)}</span>
      </label>
      <button type="button" className="stp" aria-label={`Plus ${fmtKg(step)} kg`} onClick={() => bump(1)}>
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
  if (deload) {
    return (
      <div className="flag">
        <span className="note">Deload · 2 sets · about −10%{def.hasDrop ? ' · no drop set' : ''}</span>
      </div>
    );
  }
  if (usesWeight(def) && lastWeight !== null && current !== null && current !== lastWeight) {
    const up = current > lastWeight;
    return (
      <div className="flag" aria-live="polite">
        <span className={up ? 'up' : 'down'}>
          <Icon name="up" />
          {up ? 'Weight up' : 'Weight down'} · {fmtKg(lastWeight)} → {fmtKg(current)}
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
          Go up → {fmtKg(suggestion.weight)}
          <span className="why">
            {suggestion.why === 'both' ? 'topped + light' : suggestion.why === 'light' ? 'felt light' : 'all sets topped'}
          </span>
        </button>
      );
      break;
    case 'too_heavy':
      body = (
        <button type="button" className="hint" onClick={() => onApply(suggestion.weight)}>
          <Icon name="low" />
          Drop to {fmtKg(suggestion.weight)}
          <span className="why">first set fell short</span>
        </button>
      );
      break;
    case 'hold':
      body = <span className="hold">{suggestion.why === 'heavy' ? 'Hold · felt heavy last time' : 'Hold · chase reps'}</span>;
      break;
    case 'harder':
      body = <span className="note">All sets topped · make it harder</span>;
      break;
    default:
      body = (
        <span className="note">
          {usesWeight(def)
            ? def.initialWeight !== null
              ? `First session · program weight ${fmtKg(def.initialWeight)}`
              : 'First session · find your working weight'
            : 'First session'}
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

const statusText = (s: SetStatus | null) => (s === 'top' ? ', top of range' : s === 'low' ? ', below range' : '');

function RepInput({
  def, idx, value, onChange, className,
}: { def: ExerciseDef; idx: number; value: string; onChange: (v: string) => void; className?: string }) {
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
        distance ? `${def.nameEn} walk ${idx + 1}, metres, target ${hi}${statusText(status)}` : `${def.nameEn} set ${idx + 1} reps, target ${lo} to ${hi}${statusText(status)}`
      }
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  );
}

function FeelingButtons({ value, onChange }: { value: Feeling | null; onChange: (f: Feeling | null) => void }) {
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
          <b>{f === 'light' ? 'Light' : 'Heavy'}</b>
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
  onLight: () => void;
}

export function ExerciseCard({ def, draft, last, deload, variant, error, onChange, onLight }: CardProps) {
  const [copied, setCopied] = useState(false);
  const lastTap = useRef(0);
  const suggestion = suggest(def, last, { deload });
  const n = setsFor(def, deload);
  const weight = parseNumber(draft.weight);
  const weights = setWeights(def, weight, deload);
  const weightInvalid = draft.weight.trim() !== '' && weight === null;
  const scheme = schemeText(def, deload);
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
      toast.error('Could not copy. Long-press the name instead.');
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

  const feeling = (
    <FeelingButtons
      value={draft.feeling}
      onChange={(f) => {
        if (f === 'light') onLight();
        onChange({ feeling: f });
      }}
    />
  );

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
        <div className="c-name" data-copied={copied || undefined} onPointerUp={tapName} title="Double-tap to copy">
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
            {copied ? 'Copied' : ''}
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
      {weightInvalid && <p className="field-error">Weight must be a number, like 62.5</p>}

      <ProgressLine
        def={def}
        suggestion={suggestion}
        lastWeight={last?.weight ?? null}
        current={weight}
        deload={deload}
        onApply={(w) => onChange({ weight: fmtKg(w) })}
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
          <div className="feel" role="radiogroup" aria-label="Feeling">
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
          <span className="fgrp" role="radiogroup" aria-label="Feeling">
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
                  {def.scheme === 'distance' && <span className="unit">m</span>}
                </div>
              );
            })}
          </div>
          <div className="feel" role="radiogroup" aria-label="Feeling">
            {feeling}
          </div>
        </>
      )}

      {drop && (
        <div className="dropset">
          <span className="dl">
            <Icon name="drop" />
            Drop
            <span className="dw disp">{weight === null ? '—' : <Kg value={dropWeight(def, weight) ?? 0} />}</span>
          </span>
          <span className="dt">
            reps to
            <br />
            failure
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
            aria-label={`${def.nameEn} drop set, reps to failure`}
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
