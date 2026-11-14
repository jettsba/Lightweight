import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { topWeight } from '../../shared/achievements';
import { fmtKg } from '../../shared/format';
import { localDate } from '../../shared/program';
import { Dur } from '../components/Clock';
import { e1rm, setValue } from '../../shared/progression';
import { logDef, workoutVolume } from '../../shared/stats';
import type { ExerciseDef, History, HistoryWorkout, SetEntry } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { Tabs } from '../components/Tabs';
import { useHistory } from '../lib/api';
import { errText, type T, useT } from '../lib/i18n';
import { kgToLb, useUnits } from '../lib/units';
import { Link } from '../lib/router';
import { useTokens } from '../lib/themes';
import { csv, download } from '../lib/download';


/** The plan the progress is read in: a line of text with an arrow, opening the app's own list
 *  (not the system one). It stays mounted so it can fold away as it unfolded. */
function PlanPick({ label, value, options, onPick }: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.id === value) ?? options[0]!;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const move = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(list.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };

  return (
    <div className="plan-pick" ref={root} data-open={open || undefined}>
      <button
        ref={btn}
        type="button"
        className="plan-pick-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current.name}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="plan-pick-v">{current.name}</span>
        <Icon name="next" />
      </button>
      <ul ref={list} className="plan-pick-menu" role="listbox" aria-label={label} inert={!open} onKeyDown={move}>
        {options.map((o, i) => (
          <li key={o.id} style={{ '--i': i } as React.CSSProperties}>
            <button
              type="button"
              role="option"
              aria-selected={o.id === value}
              onClick={() => {
                onPick(o.id);
                setOpen(false);
                btn.current?.focus({ preventScroll: true });
              }}
            >
              <span>{o.name}</span>
              {o.id === value && <Icon name="check" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function setsText(t: T, def: ExerciseDef | null, l: HistoryWorkout['logs'][number]): ReactNode {
  const measure = def?.measure ?? 'reps';
  const parts = [...l.sets]
    .sort((a, b) => a.idx - b.idx)
    .map((s) => {
      const v = setValue({ measure }, s);
      if (v === null) return '—';
      if (measure !== 's') return measure === 'm' ? `${v} ${t.unit.m}` : String(v);
      // Time as the plan writes it: 1m 30s.
      return <Dur seconds={v} />;
    });
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && ' · '}
          {p}
        </Fragment>
      ))}
      {l.dropReps !== null ? t.logs.drop(l.dropReps) : ''}
    </>
  );
}

/** Two sessions on one day must not share an axis label, or the chart stops telling them apart. */
function axisLabels(t: T, isos: string[]): string[] {
  const days = isos.map((i) => t.fmt.shortDate(i));
  const dup = new Set(days.filter((d, i) => days.indexOf(d) !== i));
  return isos.map((iso, i) =>
    dup.has(days[i]!) ? `${days[i]} ${new Date(iso).toTimeString().slice(0, 5)}` : days[i]!,
  );
}

/** A domain and ticks on round steps: recharts left to itself picks 30 / 27 / 23 / 19. */
function niceScale(values: number[]): { domain: [number, number]; ticks: number[] } {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, 1);
  const step = span <= 10 ? 5 : span <= 40 ? 10 : 25;
  const from = Math.max(0, Math.floor((lo - span * 0.25) / step) * step);
  const to = Math.ceil((hi + span * 0.25) / step) * step;
  const ticks: number[] = [];
  for (let v = from; v <= to; v += step) ticks.push(v);
  return { domain: [from, to], ticks };
}

/** Charts follow an exercise by name and by how it is loaded — 20 kg a side is not 20 kg. */
const keyOf = (d: Pick<ExerciseDef, 'nameKey' | 'load'>) => `${d.nameKey}|${d.load}`;

/** What a set produced: reps for most lifts, metres for a loaded carry, seconds for a hold —
 *  one column, with the `measure` column saying which. Weights stay in kilograms: a data export is
 *  canonical, not what the screen happens to show. */
function setResult(s: SetEntry): number | null {
  return s.reps ?? s.distance ?? s.seconds ?? null;
}

function toCsv(h: History): string {
  const defs = new Map(h.exercises.map((e) => [e.id, e]));
  const rows = [['date', 'plan', 'day', 'week', 'exercise', 'set', 'weight_kg', 'load', 'result', 'measure', 'feeling', 'drop_weight', 'drop_reps']];
  for (const w of [...h.workouts].reverse()) {
    for (const l of w.logs) {
      const def = logDef(l, defs);
      for (const s of [...l.sets].sort((a, b) => a.idx - b.idx)) {
        const result = setResult(s);
        rows.push([
          // The day it was trained where it was trained: a UTC date slips back for a late session.
          localDate(new Date(w.startedAt)), w.planName ?? '', w.dayCode, String(w.week), def?.name ?? l.exerciseId, String(s.idx + 1),
          s.weight === null ? '' : String(s.weight), def?.load ?? '', result === null ? '' : String(result), def?.measure ?? '',
          l.feeling ?? '', s.idx === 0 && l.dropWeight !== null ? String(l.dropWeight) : '',
          s.idx === 0 && l.dropReps !== null ? String(l.dropReps) : '',
        ]);
      }
    }
  }
  return csv(rows);
}

/** The JSON export, with each set folded to one `result` and the separate distance dropped — the
 *  same move as the CSV. The live history keeps its reps/distance shape; only the download is
 *  reshaped. */
function toJsonExport(h: History) {
  return {
    // A set's `result` is in its exercise's `measure`: reps, metres (m) or seconds (s).
    units: { weight: 'kg', distance: 'm', time: 's' },
    ...h,
    workouts: h.workouts.map((w) => ({
      ...w,
      logs: w.logs.map((l) => ({
        ...l,
        sets: l.sets.map((s) => ({ idx: s.idx, weight: s.weight, result: setResult(s) })),
      })),
    })),
  };
}

function Tip({ active, payload, label, unit, fmt }: { active?: boolean; payload?: { name: string; value: number }[]; label?: string; unit: string; fmt: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <span>{label}</span>
      {payload.map((p) => (
        <span key={p.name} style={{ display: 'block', marginTop: 4 }}>
          {p.name} <b>{fmt(p.value)} {unit}</b>
        </span>
      ))}
    </div>
  );
}

/** Direct label on the last point only: identity without making the reader match colours to a legend. */
function endLabel(count: number, text: string, fill: string, size: number, weight: number) {
  return (p: { x?: number | string; y?: number | string; index?: number }) =>
    p.index === count - 1 ? (
      <text x={Number(p.x ?? 0) + 8} y={Number(p.y ?? 0) + 4} fill={fill} fontSize={Math.max(12, size)} fontWeight={weight} fontFamily="Tektur Variable">
        {text}
      </text>
    ) : (
      <g />
    );
}

/** On a touch screen a chart reads out a point only on a tap: a finger that moves is scrolling
 *  the page, and lighting up bars and dots under it is noise. A mouse keeps its hover. */
function useTapTip() {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [fine] = useState(() => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches);
  useEffect(() => {
    if (!shown) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setShown(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [shown]);
  if (fine) return { props: { ref: box }, active: undefined };
  return {
    props: {
      ref: box,
      onPointerDown: (e: React.PointerEvent) => (start.current = { x: e.clientX, y: e.clientY, moved: false }),
      onPointerMove: (e: React.PointerEvent) => {
        const s = start.current;
        if (s && !s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) {
          s.moved = true;
          setShown(false);
        }
      },
      onPointerUp: () => {
        if (start.current && !start.current.moved) setShown(true);
        start.current = null;
      },
      onPointerCancel: () => {
        start.current = null;
        setShown(false);
      },
    },
    // Undefined lets the chart follow the tap; false keeps it quiet through a scroll.
    active: shown ? undefined : false,
  };
}


export function Logs() {
  const t = useT();
  // The charts draw in SVG attributes, which take colours, not CSS variables: read the theme's.
  const tok = useTokens();
  const AXIS = { fill: tok.muted, fontSize: 12, fontFamily: 'Tektur Variable, sans-serif', letterSpacing: '0.05em' };
  const GRID = tok.line2;
  const RED = tok.accent;
  const MUTED = tok.muted;
  const sys = useUnits((s) => s.sys);
  // Weights in the logs are stored in kg; charts, tables and tooltips show the active unit.
  const toW = (kg: number) => (sys === 'imperial' ? kgToLb(kg) : kg);
  const showW = (displayNum: number) => (sys === 'imperial' ? String(Math.round(displayNum * 10) / 10) : fmtKg(displayNum));
  // The last history seen shows at once and refreshes underneath (see cache.ts).
  const hist = useHistory();
  const h = hist.data ?? null;
  // A failed refresh keeps the page it already has; only a page with nothing shows the error.
  const error = !h && hist.error ? errText(t, hist.error, t.logs.couldNotLoad) : null;
  const [exKey, setExKey] = useState<string | null>(null);
  // Progress is read one plan at a time; 'all' merges the same exercise across every plan.
  const [planPick, setPlanPick] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Only content that arrived while the page waited develops in; a cached page is just there.
  const develop = !hist.hadIt;
  const progTip = useTapTip();
  const volTip = useTapTip();

  const defs = useMemo(() => new Map((h?.exercises ?? []).map((e) => [e.id, e])), [h]);

  // Every plan the logs come from, most recently trained first, named as its newest workout named
  // it: an archived or deleted plan still has its history, and still answers to its name.
  const plans = useMemo(() => {
    const by = new Map<string, string>();
    for (const w of h?.workouts ?? []) if (!by.has(w.planId)) by.set(w.planId, w.planName ?? t.logs.planGone);
    return [...by].map(([id, name]) => ({ id, name }));
  }, [h, t]);
  // The plan last trained is what opens; a pick that no longer has logs falls back to it.
  const plan = planPick === 'all' || plans.some((p) => p.id === planPick) ? planPick! : (plans[0]?.id ?? 'all');
  const workouts = useMemo(
    () => (plan === 'all' ? (h?.workouts ?? []) : (h?.workouts ?? []).filter((w) => w.planId === plan)),
    [h, plan],
  );

  // One chart per exercise as named and loaded, inside the chosen plan — or, under All, across
  // every plan it was trained in, the repeats merged into one button and one line. Weighted rep
  // work only, most-logged first, anchors leading on ties. The newest log names it.
  const logged = useMemo(() => {
    const by = new Map<string, { def: ExerciseDef; n: number }>();
    for (const w of workouts) {
      for (const l of w.logs) {
        const def = logDef(l, defs);
        if (!def || l.weight === null || def.load === 'bodyweight' || def.measure !== 'reps') continue;
        const k = keyOf(def);
        const got = by.get(k);
        if (got) got.n++;
        else by.set(k, { def, n: 1 });
      }
    }
    return [...by.values()].sort((a, b) => Number(b.def.role === 'anchor') - Number(a.def.role === 'anchor') || b.n - a.n);
  }, [workouts, defs]);

  const current = (exKey ? logged.find((x) => keyOf(x.def) === exKey) : logged[0])?.def;

  const series = useMemo(() => {
    if (!current) return [];
    const k = keyOf(current);
    const rows = [...workouts]
      .reverse()
      .flatMap((w) => {
        const l = w.logs.find((x) => {
          const d = logDef(x, defs);
          return d !== null && keyOf(d) === k;
        });
        if (!l) return [];
        const top = topWeight(current, l);
        const first = [...l.sets].sort((a, b) => a.idx - b.idx)[0];
        if (top === null || !first?.reps) return [];
        const conv = sys === 'imperial' ? kgToLb : (x: number) => x;
        return [{ iso: w.finishedAt ?? w.startedAt, top: conv(top), e1rm: conv(e1rm(top, first.reps)) }];
      });
    const labels = axisLabels(t, rows.map((r) => r.iso));
    return rows.map((r, i) => ({ ...r, date: labels[i]! }));
  }, [workouts, current, defs, t, sys]);

  const volumes = useMemo(() => {
    if (!h) return [];
    const conv = sys === 'imperial' ? kgToLb : (x: number) => x;
    const rows = [...h.workouts].reverse().map((w) => ({ iso: w.finishedAt ?? w.startedAt, day: w.dayCode, volume: conv(workoutVolume(h, w, defs)) }));
    const labels = axisLabels(t, rows.map((r) => r.iso));
    return rows.map((r, i) => ({ ...r, date: labels[i]! }));
  }, [h, defs, t, sys]);

  if (error) {
    return (
      <>
        <Header />
        <main className="screen">
          <div className="center-note">
            <h2 className="disp">{t.logs.didntLoad}</h2>
            <p>{error}</p>
          </div>
        </main>
      </>
    );
  }

  const unit =
    current?.load === 'per_side' ? t.fmt.loadUnit('per_side') : current?.load === 'added' ? (sys === 'imperial' ? t.unit.addedLb : t.unit.added) : t.fmt.weightUnit;

  return (
    <>
      <Header />
      <main className="screen">
        <Tabs tab="data" />
        <div className="logs-top">
          <h1 className="disp">{t.logs.title}</h1>
          <div className="acts">
            <button type="button" className="btn-line" disabled={!h?.workouts.length} onClick={() => h && download('lightweight-journal-log.csv', 'text/csv', toCsv(h))}>
              <Icon name="download" /> CSV
            </button>
            <button
              type="button"
              className="btn-line"
              disabled={!h?.workouts.length}
              onClick={() => h && download('lightweight-journal-log.json', 'application/json', JSON.stringify(toJsonExport(h), null, 2))}
            >
              <Icon name="download" /> JSON
            </button>
          </div>
        </div>

        {!h ? (
          <div aria-busy="true" aria-label={t.logs.loading} style={{ display: 'grid', gap: 12 }}>
            <div className="sk" style={{ height: 70 }} />
            <div className="sk" style={{ height: 260 }} />
          </div>
        ) : h.workouts.length === 0 ? (
          <div className={develop ? 'center-note develop' : 'center-note'}>
            <h2 className="disp">{t.logs.none}</h2>
            <p>{t.logs.noneText}</p>
            <Link to="/" className="btn-line bone" style={{ justifySelf: 'center', textDecoration: 'none' }}>
              {t.logs.goTrain}
            </Link>
          </div>
        ) : (
          <div className={develop ? 'develop' : undefined}>
            <div className="logs-grid">
              <section className="panel" aria-labelledby="prog-h">
                <div className="panel-top">
                  <h2 id="prog-h" className="disp">
                    {t.logs.progress}
                  </h2>
                  {plans.length > 1 && (
                    <PlanPick
                      label={t.logs.plan}
                      value={plan}
                      options={[{ id: 'all', name: t.logs.allPlans }, ...plans]}
                      onPick={setPlanPick}
                    />
                  )}
                </div>
                <div className="ex-select" role="group" aria-label={t.logs.exercise}>
                  {logged.map(({ def }) => (
                    <button key={keyOf(def)} type="button" aria-pressed={current !== undefined && keyOf(def) === keyOf(current)} onClick={() => setExKey(keyOf(def))}>
                      {def.name}
                    </button>
                  ))}
                </div>
                {series.length < 2 ? (
                  <p className="muted">
                    {t.logs.twoSessions} {series.length === 1 ? t.logs.firstOne(`${showW(series[0]!.top)} ${unit}`) : ''}
                  </p>
                ) : (
                  <>
                    <div className="chart-box" {...progTip.props}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={series} margin={{ top: 12, right: 44, bottom: 0, left: 0 }}>
                          <CartesianGrid stroke={GRID} vertical={false} />
                          <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                          <YAxis
                            tick={AXIS}
                            tickLine={false}
                            axisLine={false}
                            width={44}
                            {...niceScale(series.flatMap((p) => [p.top, p.e1rm]))}
                            allowDecimals={false}
                          />
                          <Tooltip active={progTip.active} content={<Tip unit={unit} fmt={showW} />} cursor={{ stroke: MUTED, strokeWidth: 1 }} />
                          <Line
                            type="linear" dataKey="e1rm" name={t.logs.e1rm} stroke={MUTED} strokeWidth={2} strokeDasharray="5 5" dot={false}
                            activeDot={{ r: 4, fill: MUTED, stroke: tok.ground, strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, showW(Math.round(series[series.length - 1]!.e1rm * 10) / 10), MUTED, 13, 700)}
                          />
                          <Line
                            type="linear" dataKey="top" name={t.logs.topSet} stroke={RED} strokeWidth={2}
                            dot={{ r: 4, fill: RED, stroke: tok.ground, strokeWidth: 2 }}
                            activeDot={{ r: 6, fill: RED, stroke: tok.ground, strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, showW(series[series.length - 1]!.top), tok.fg, 13, 900)}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="chart-legend">
                      <span>
                        <i />
                        {t.logs.legendTop(unit)}
                      </span>
                      <span>
                        <i className="dash" />
                        {t.logs.legendE1rm}
                      </span>
                    </p>
                  </>
                )}
              </section>

              <section className="panel" aria-labelledby="vol-h">
                <h2 id="vol-h" className="disp">
                  {t.logs.volumeTitle(t.fmt.weightUnit)}
                </h2>
                <div className="chart-box" {...volTip.props}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volumes} margin={{ top: 12, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}${t.unit.thousands}` : String(v))} />
                      <Tooltip
                        active={volTip.active}
                        cursor={{ fill: tok.line2 }}
                        content={({ active, payload }) =>
                          active && payload?.[0] ? (
                            <div className="chart-tip">
                              <span>
                                {t.logs.tipDay(String((payload[0].payload as { date: string }).date), String((payload[0].payload as { day: string }).day))}
                              </span>
                              <b>
                                {showW(Number(payload[0].value))} {t.fmt.weightUnit}
                              </b>
                            </div>
                          ) : null
                        }
                      />
                      <Bar dataKey="volume" name={t.logs.volume} fill={RED} isAnimationActive={false} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="chart-legend">{t.logs.volumeNote}</p>
              </section>
            </div>

            <section className="panel" aria-labelledby="table-h" style={{ marginTop: 30 }}>
              <h2 id="table-h" className="disp">
                {t.logs.every}
              </h2>
              <div className="table-wrap">
                <table className="log">
                  <thead>
                    <tr>
                      <th>{t.logs.th.date}</th>
                      <th>{t.logs.th.day}</th>
                      <th className="mid">{t.logs.th.week}</th>
                      <th>{t.logs.th.time}</th>
                      <th className="mid">{t.logs.th.exercises}</th>
                      <th>{t.logs.th.volume}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.workouts.map((w) => {
                      const isOpen = open === w.id;
                      return (
                        <Fragment key={w.id}>
                          <tr
                            className="row"
                            tabIndex={0}
                            aria-expanded={isOpen}
                            onClick={() => setOpen(isOpen ? null : w.id)}
                            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(isOpen ? null : w.id))}
                          >
                            <td>{t.fmt.date(w.finishedAt ?? w.startedAt)}</td>
                            <td className="day-cell disp">{w.dayCode}</td>
                            <td className="num mid">{w.week}</td>
                            <td className="num">{w.finishedAt ? <Dur seconds={(Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000} /> : '—'}</td>
                            <td className="num mid">{w.logs.length}</td>
                            <td className="num">{showW(toW(workoutVolume(h, w, defs)))}</td>
                          </tr>
                          {isOpen && (
                            <tr>
                              <td colSpan={6} className="detail">
                                <ul>
                                  {[...w.logs]
                                    .sort((a, b) => (logDef(a, defs)?.position ?? 0) - (logDef(b, defs)?.position ?? 0))
                                    .map((l) => {
                                      const def = logDef(l, defs);
                                      return (
                                        <li key={l.exerciseId}>
                                          <span>
                                            {def?.slot} {def?.name ?? l.exerciseId}
                                            {l.feeling !== 'normal' && <span className={l.feeling === 'heavy' ? 'red' : ''}> · {l.feeling === 'heavy' ? t.card.heavy : t.card.light}</span>}
                                            {l.prevWeight !== null && l.weight !== null && l.weight !== l.prevWeight && (
                                              <span className={l.weight > l.prevWeight ? '' : 'red'}> · {t.fmt.weightNum(l.prevWeight)} → {t.fmt.weightNum(l.weight)}</span>
                                            )}
                                          </span>
                                          <span className="num">
                                            {l.weight !== null ? `${t.fmt.weightNum(l.weight)} ${t.fmt.weightUnit} · ` : ''}
                                            {setsText(t, def, l)}
                                          </span>
                                        </li>
                                      );
                                    })}
                                </ul>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
