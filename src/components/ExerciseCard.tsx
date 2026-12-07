import clsx from 'clsx';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { parseDuration, parseInteger, parseNumber } from '../../shared/format';
import { rangeFor, toFailure } from '../../shared/program';
import {
  defaultWeight, dropWeight, evaluateSet, roundTo, type SetStatus, setValue, setWeights, suggest, type Suggestion, usesWeight,
} from '../../shared/progression';
import type { ExerciseDef, ExerciseLog, FeelingMark, PastLog, SaveExerciseBody, SetEntry } from '../../shared/types';
import type { CardDraft } from '../lib/draft';
import { fmtWeight, parseWeightKg, parseWeightNear, type UnitSystem, useUnits } from '../lib/units';
import { type T, tNow, useT } from '../lib/i18n';
import { SecRange } from './Clock';
import { Icon, Inf } from './Icon';
import { type InfoPatch, InfoSheet } from './InfoSheet';
import { showPill, toast } from './Pill';
import cableFill from '../assets/equip/cable-fill.png';
import cableLines from '../assets/equip/cable-lines.png';
import plateFill from '../assets/equip/plate-fill.png';
import plateLines from '../assets/equip/plate-lines.png';
import dumbbellFill from '../assets/equip/dumbbell-fill.png';
import dumbbellLines from '../assets/equip/dumbbell-lines.png';

const lead = (name: string) => name.slice(0, name.lastIndexOf(' ') + 1);
const tail = (name: string) => name.slice(name.lastIndexOf(' ') + 1);

/** Each drawing as two masks — its body and its linework — so both inks come from tokens. */
const EQUIP = {
  plates: { ['--equip-fill' as string]: `url(${plateFill})`, ['--equip-lines' as string]: `url(${plateLines})` },
  cable: { ['--equip-fill' as string]: `url(${cableFill})`, ['--equip-lines' as string]: `url(${cableLines})` },
  dumbbells: { ['--equip-fill' as string]: `url(${dumbbellFill})`, ['--equip-lines' as string]: `url(${dumbbellLines})` },
} as const;

// ---------------------------------------------------------------- what a set counts

/** A typed set value: whole reps, metres, or time as seconds ("90") or minutes ("1:30"). */
function parseSet(def: ExerciseDef, text: string): number | null {
  if (def.measure === 's') return parseDuration(text);
  return def.measure === 'm' ? parseNumber(text) : parseInteger(text);
}

/** A stored set value as the field shows it. Mid-workout, time is plain seconds — "90", not
 *  1m 30s: it is what fits a set's cell and reads fastest between sets. The plan, the finish
 *  screen and the log write it out in full. */
export function showSet(_def: Pick<ExerciseDef, 'measure'>, v: number): string {
  return String(v);
}

function entryOf(def: ExerciseDef, idx: number, weight: number | null, v: number | null): SetEntry {
  return {
    idx, weight,
    reps: def.measure === 'reps' ? v : null,
    distance: def.measure === 'm' ? v : null,
    seconds: def.measure === 's' ? v : null,
  };
}

// ---------------------------------------------------------------- draft <-> body

/** The weights a card can show unprompted; typed text equal to one of them means that weight. */
export function knownWeights(def: ExerciseDef, last: ExerciseLog | null): (number | null)[] {
  const s = suggest(def, last);
  return [last?.weight ?? null, s.weight, def.initialWeight];
}

export function freshDraft(def: ExerciseDef, last: ExerciseLog | null, sys: UnitSystem): CardDraft {
  const s = suggest(def, last);
  const w = defaultWeight(s, last);
  return {
    weight: w === null ? '' : fmtWeight(w, sys),
    sets: Array.from({ length: def.sets }, () => ''),
    feeling: null,
    dropReps: '',
    dirty: false,
    savedAt: null,
  };
}

export function draftFromLog(def: ExerciseDef, log: ExerciseLog, sys: UnitSystem): CardDraft {
  const n = def.sets;
  const byIdx = new Map(log.sets.map((s) => [s.idx, s]));
  return {
    weight: log.weight === null ? '' : fmtWeight(log.weight, sys),
    sets: Array.from({ length: n }, (_, i) => {
      const s = byIdx.get(i);
      const v = setValue(def, s);
      return v === null ? '' : showSet(def, v);
    }),
    feeling: log.feeling === 'normal' ? null : log.feeling,
    dropReps: log.dropReps === null ? '' : String(log.dropReps),
    dirty: false,
    savedAt: log.savedAt,
  };
}

export type BuildResult = { empty: true } | { empty: false; error: string } | { empty: false; error: null; body: SaveExerciseBody };

/** Validates a card and turns it into the request body. Empty cards are skipped, not saved. */
/** `known`: weights this card was shown with (last time, the suggestion, the plan's start), so a
 *  weight left as shown is saved as that weight. */
export function buildBody(def: ExerciseDef, d: CardDraft, sys: UnitSystem, known: (number | null)[] = []): BuildResult {
  const raw = d.sets.slice(0, def.sets);
  const values = raw.map((t) => (t.trim() === '' ? null : parseSet(def, t)));
  const drop = d.dropReps.trim() === '' ? null : parseInteger(d.dropReps);
  // Built in a save handler, not a render: the language is read as it is right now.
  const t = tNow().card;
  if (!raw.some((t) => t.trim() !== '') && d.dropReps.trim() === '') return { empty: true };
  if (values.some((v, i) => v === null && (raw[i] ?? '').trim() !== '')) {
    return { empty: false, error: def.measure === 'm' ? t.errDistance : def.measure === 's' ? t.errTime : t.errReps };
  }
  if (d.dropReps.trim() !== '' && drop === null) return { empty: false, error: t.errDrop };

  let weight: number | null = null;
  if (usesWeight(def)) {
    if (d.weight.trim() === '') {
      // A carry or a hold may be logged before the weight is: the distance or time is the point.
      if (def.measure === 'reps') return { empty: false, error: t.errNoWeight };
    } else {
      weight = parseWeightNear(d.weight, sys, known);
      if (weight === null) return { empty: false, error: t.errWeight };
    }
  }
  const weights = setWeights(def, weight);
  return {
    empty: false,
    error: null,
    body: {
      weight,
      feeling: d.feeling ?? 'normal',
      dropReps: def.hasDrop ? drop : null,
      dropWeight: def.hasDrop && drop !== null ? dropWeight(def, weight) : null,
      sets: values.map((v, idx) => entryOf(def, idx, weights[idx] ?? null, v)),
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
function schemeText(t: T, def: ExerciseDef): { main: ReactNode; sub: string } {
  const n = def.sets;
  const sub = t.card.role[def.role];
  // The prescription itself is the program's, so "RPT" and the numbers stay as written.
  if (def.scheme === 'rpt') return { main: `${n} × RPT`, sub };
  const range = rangeFor(def, 0);
  const [lo, hi] = range;
  const unit = def.measure === 'm' ? ` ${t.unit.m}` : '';
  if (toFailure(range)) return { main: <>{n} × <Inf />{unit}</>, sub };
  const span = lo === hi ? `${hi}` : `${lo}–${hi}`;
  return { main: `${n} × ${span}${unit}`, sub };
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
          aria-label={t.card.weightAria(def.name, unitOf(t, def))}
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
  def, suggestion, lastWeight, fromDay, current, onApply,
}: {
  def: ExerciseDef;
  suggestion: Suggestion;
  lastWeight: number | null;
  fromDay: string | null;
  current: number | null;
  onApply: (w: number) => void;
}) {
  const t = useT();
  // The reason and, under it, the day "last time" was — right-aligned, out of the way of the advice.
  const side = (why: string | null) =>
    why || fromDay ? (
      <span className="side">
        {why && <span className="why">{why}</span>}
        {fromDay && <span className="from" title={t.card.fromDayLong(fromDay)}>{t.card.fromDay(fromDay)}</span>}
      </span>
    ) : null;
  if (usesWeight(def) && lastWeight !== null && current !== null && current !== lastWeight) {
    const up = current > lastWeight;
    return (
      <div className="flag" aria-live="polite">
        <span className={up ? 'up' : 'down'}>
          <Icon name="up" />
          {up ? t.card.weightUp : t.card.weightDown} · {t.fmt.weightNum(lastWeight)} → {t.fmt.weightNum(current)}
          {side(null)}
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
          {side(
            suggestion.why === 'both' ? t.card.whyBoth : suggestion.why === 'light' ? t.card.whyLight : suggestion.why === 'heavy_twice' ? t.card.whyHeavyTwice : t.card.whyTopped,
          )}
        </button>
      );
      break;
    case 'too_heavy':
      body = (
        <button type="button" className="hint" onClick={() => onApply(suggestion.weight)}>
          <Icon name="low" />
          {t.card.dropTo} {t.fmt.weightNum(suggestion.weight)}
          {side(t.card.fellShort)}
        </button>
      );
      break;
    case 'hold':
      body = (
        <span className="hold">
          {suggestion.why === 'heavy' ? t.card.holdHeavy : t.card.holdReps}
          {side(null)}
        </span>
      );
      break;
    case 'harder':
      body = (
        <span className="note">
          {t.card.harder}
          {side(null)}
        </span>
      );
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

/** A set's verdict, shown once the typing has paused: "10" is typed through "1", and a "short"
 *  mark flashing for that half second reads as an alarm. Clearing the field clears it at once. */
const SETTLE_MS = 180;

/** The verdict on screen, and whether it has changed since the row appeared: a row opened already
 *  filled in just sits there, only a change slides the field. */
function useSettled(status: SetStatus | null): [SetStatus | null, boolean] {
  const [shown, setShown] = useState(status);
  const first = useRef(shown);
  // Decided in the same render as the mark, so the slide starts with the move, not a frame late.
  const moved = useRef(false);
  if (shown !== first.current) moved.current = true;
  useEffect(() => {
    if (status === shown) return;
    if (status === null) {
      setShown(null);
      return;
    }
    const id = setTimeout(() => setShown(status), SETTLE_MS);
    return () => clearTimeout(id);
  }, [status, shown]);
  return [shown, moved.current];
}

/** One rep cell or RPT row, with its verdict settled: the row's colour and its mark together. */
function Settled({ status, children }: { status: SetStatus | null; children: (shown: SetStatus | null, moved: boolean) => ReactNode }) {
  const [shown, moved] = useSettled(status);
  return <>{children(shown, moved)}</>;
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
  const range = rangeFor(def, idx);
  const [lo, hi] = range;
  const fail = toFailure(range);
  const status = evaluateSet(def, idx, parseSet(def, value));
  const timed = def.measure === 's';
  const input = (
    <input
      className={clsx('rin', className)}
      inputMode="numeric"
      enterKeyHint="next"
      autoComplete="off"
      maxLength={timed || def.measure === 'm' ? 4 : 3}
      // Nothing to hit: the field asks for however many came out.
      // A space, so :placeholder-shown still tells the drawn ∞ when to show.
      placeholder={fail ? ' ' : showSet(def, hi)}
      value={value}
      aria-label={
        fail
          ? t.card.failAria(def.name, idx + 1)
          : def.measure === 'm'
          ? t.card.walkAria(def.name, idx + 1, hi, statusText(t, status))
          : timed
            ? t.card.timeAria(def.name, idx + 1, String(lo), String(hi), statusText(t, status))
            : t.card.setAria(def.name, idx + 1, lo, hi, statusText(t, status))
      }
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  );
  if (!fail) return input;
  // The placeholder can't hold a drawing: the ∞ lies over the empty field and steps aside on input.
  // The box is the field's own, so the sign centres on the field and not on its grid column.
  return (
    <span className="rin-box">
      {input}
      <Icon name="inf" className="rin-inf" />
    </span>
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
  /** What the progression reads: this exercise's last log, or its twin's from another day. */
  last: PastLog | null;
  variant: 'full' | 'compact';
  error: string | null;
  onChange: (patch: Partial<CardDraft>) => void;
  /** The tips and the photo changed from the info sheet. */
  onInfo?: (info: InfoPatch) => void;
}

export function ExerciseCard({ def, draft, last, variant, error, onChange, onInfo }: CardProps) {
  const [info, setInfo] = useState(false);
  const lastTap = useRef(0);
  const t = useT();
  const sys = useUnits((s) => s.sys);
  const suggestion = suggest(def, last);
  const n = def.sets;
  const weight = parseWeightNear(draft.weight, sys, knownWeights(def, last));
  const weights = setWeights(def, weight);
  const weightInvalid = draft.weight.trim() !== '' && weight === null;
  const scheme = schemeText(t, def);
  const drop = def.hasDrop;

  const setSet = (i: number, v: string) => {
    const sets = [...draft.sets];
    while (sets.length < n) sets.push('');
    sets[i] = v;
    onChange({ sets });
  };

  async function copy() {
    try {
      await navigator.clipboard.writeText(def.name);
      // Said at the top, where every toast is, rather than as a mark squeezed into the name.
      showPill(t.card.copied);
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
      className={clsx('card', variant, `role-${def.role}`, def.role === 'finisher' && 'finisher')}
      aria-label={`${def.slot}. ${def.name}`}
    >
      <header className="c-hd">
        {def.equipment && <span className="c-equip" data-kind={def.equipment} style={EQUIP[def.equipment]} aria-hidden="true" />}
        <span className="c-no disp">{def.slot}</span>
        <div className="c-name" onPointerUp={tapName} title={t.card.tapToCopy}>
          <h2 className="c-en disp">
            {/* The (i) rides with the last word, never alone on a line of its own. */}
            {lead(def.name)}
            <span className="c-last">
              {tail(def.name)}
              <button
              type="button"
              className="c-info"
              aria-label={t.card.about(def.name)}
              // Its own tap: not half of a double-tap on the name.
              onPointerUp={(e) => e.stopPropagation()}
              onClick={() => setInfo(true)}
            >
                <span aria-hidden="true">i</span>
              </button>
            </span>
          </h2>
          {def.subtitle && <p className="c-ru">{def.subtitle}</p>}
        </div>
      </header>
      {info && <InfoSheet def={def} onClose={() => setInfo(false)} onSaved={onInfo} />}

      <div className="load">
        <WeightBox def={def} value={draft.weight} invalid={weightInvalid} onChange={(v) => onChange({ weight: v })} />
        <div className="sbox">
          <b className="sch disp">
            {/* Mid-workout, time is seconds: 3 × 90–120s. */}
            {def.measure === 's' && def.scheme !== 'rpt' ? (
              <>
                {def.sets} × <SecRange lo={rangeFor(def, 0)[0]} hi={rangeFor(def, 0)[1]} />
              </>
            ) : (
              scheme.main
            )}
          </b>
          <span>{scheme.sub}</span>
        </div>
      </div>
      {weightInvalid && <p className="field-error">{t.card.errWeight}</p>}

      <ProgressLine
        def={def}
        suggestion={suggestion}
        lastWeight={last?.weight ?? null}
        // Named only when "last time" was another day: the same work there counts here too.
        fromDay={last && last.exerciseId !== def.id && last.dayCode !== def.dayCode ? last.dayCode : null}
        current={weight}
        onApply={(w) => onChange({ weight: fmtWeight(w, sys) })}
      />

      {def.scheme === 'rpt' ? (
        <>
          <ol className="sets">
            {Array.from({ length: n }, (_, i) => {
              const v = draft.sets[i] ?? '';
              const status = evaluateSet(def, i, parseSet(def, v));
              const [lo, hi] = rangeFor(def, i);
              const w = weights[i];
              return (
                <Settled key={i} status={status}>
                  {(shown, moved) => (
                    <li className={clsx('set', shown, shown && 'marked', moved && 'moved')}>
                      <span className="sn">{i + 1}</span>
                      <span className="sw disp">{w === null || w === undefined ? '—' : <Kg value={w} />}</span>
                      <span className={toFailure(rangeFor(def, i)) ? 'sr sr-fail' : 'sr num'}>
                        {toFailure(rangeFor(def, i)) ? t.card.failShort : `${lo}–${hi}`}
                      </span>
                      <RepInput def={def} idx={i} value={v} onChange={(val) => setSet(i, val)} />
                      <Mark status={shown} />
                    </li>
                  )}
                </Settled>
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
            const status = evaluateSet(def, i, parseSet(def, v));
            return (
              <Settled key={i} status={status}>
                {(shown) => (
                  <div className={clsx('cell', shown)}>
                    <RepInput def={def} idx={i} value={v} onChange={(val) => setSet(i, val)} />
                    <Mark status={shown} />
                    {def.measure !== 'reps' && <span className="unit">{def.measure === 'm' ? t.unit.m : t.unit.sec}</span>}
                  </div>
                )}
              </Settled>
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
              const status = evaluateSet(def, i, parseSet(def, v));
              return (
                <Settled key={i} status={status}>
                  {(shown) => (
                    <div className={clsx('cell', shown)}>
                      <RepInput def={def} idx={i} value={v} onChange={(val) => setSet(i, val)} />
                      <Mark status={shown} />
                      {def.measure !== 'reps' && <span className="unit">{def.measure === 'm' ? t.unit.m : t.unit.sec}</span>}
                    </div>
                  )}
                </Settled>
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
            aria-label={t.card.dropAria(def.name)}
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
