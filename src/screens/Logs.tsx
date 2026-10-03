import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { topWeight } from '../../shared/achievements';
import { fmtClock, fmtKg } from '../../shared/format';
import { e1rm } from '../../shared/progression';
import { workoutVolume } from '../../shared/stats';
import type { ExerciseDef, History, HistoryWorkout, SetEntry } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { Tabs } from '../components/Tabs';
import { api } from '../lib/api';
import { errText, type T, useT } from '../lib/i18n';
import { kgToLb, useUnits } from '../lib/units';
import { Link } from '../lib/router';

const AXIS = { fill: '#aaa294', fontSize: 12, fontFamily: 'Tektur Variable, sans-serif', letterSpacing: '0.05em' };
const GRID = 'rgba(233,225,205,0.12)';
const RED = '#ef4a3c';
const MUTED = '#aaa294';

function setsText(t: T, def: ExerciseDef | undefined, l: HistoryWorkout['logs'][number]): string {
  const parts = [...l.sets]
    .sort((a, b) => a.idx - b.idx)
    .map((s) => (def?.scheme === 'distance' ? `${s.distance ?? '—'} ${t.unit.m}` : String(s.reps ?? '—')));
  return parts.join(' · ') + (l.dropReps !== null ? t.logs.drop(l.dropReps) : '');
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

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What a set produced: reps for most lifts, metres for a loaded carry, one day seconds for a
 *  hold. One column instead of a reps column and a distance column, so the export already has the
 *  shape the plan editor is heading towards. Weights stay in kilograms — a data export is
 *  canonical, not what the screen happens to show. */
function setResult(s: SetEntry): string {
  if (s.reps !== null) return String(s.reps);
  if (s.distance !== null) return String(s.distance);
  return '';
}

function toCsv(h: History): string {
  const defs = new Map(h.exercises.map((e) => [e.id, e]));
  const rows = [['date', 'day', 'week', 'exercise', 'set', 'weight_kg', 'load', 'result', 'feeling', 'drop_weight', 'drop_reps']];
  for (const w of [...h.workouts].reverse()) {
    for (const l of w.logs) {
      const def = defs.get(l.exerciseId);
      for (const s of [...l.sets].sort((a, b) => a.idx - b.idx)) {
        rows.push([
          (w.finishedAt ?? w.startedAt).slice(0, 10), w.dayCode, String(w.week), def?.nameEn ?? l.exerciseId, String(s.idx + 1),
          s.weight === null ? '' : String(s.weight), def?.load ?? '', setResult(s),
          l.feeling ?? '', s.idx === 0 && l.dropWeight !== null ? String(l.dropWeight) : '',
          s.idx === 0 && l.dropReps !== null ? String(l.dropReps) : '',
        ]);
      }
    }
  }
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(',')).join('\n');
}

/** The JSON export, with each set folded to one `result` and the separate distance dropped — the
 *  same move as the CSV. The live history keeps its reps/distance shape; only the download is
 *  reshaped. */
function toJsonExport(h: History) {
  return {
    ...h,
    workouts: h.workouts.map((w) => ({
      ...w,
      logs: w.logs.map((l) => ({
        ...l,
        sets: l.sets.map((s) => ({ idx: s.idx, weight: s.weight, result: s.reps ?? s.distance })),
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

/** The last history this page saw. Coming back shows it at once and refreshes underneath,
 *  instead of making every visit wait on the network for numbers it already had. */
let cached: History | null = null;

export function Logs() {
  const t = useT();
  const sys = useUnits((s) => s.sys);
  // Weights in the logs are stored in kg; charts, tables and tooltips show the active unit.
  const toW = (kg: number) => (sys === 'imperial' ? kgToLb(kg) : kg);
  const showW = (displayNum: number) => (sys === 'imperial' ? String(Math.round(displayNum * 10) / 10) : fmtKg(displayNum));
  const [h, setH] = useState<History | null>(cached);
  const [error, setError] = useState<string | null>(null);
  const [exId, setExId] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // Only content that arrived while the page waited develops in; a cached page is just there.
  const [develop] = useState(cached === null);

  useEffect(() => {
    let alive = true;
    api
      .history()
      .then((next) => {
        cached = next;
        if (alive) setH(next);
      })
      .catch((e: unknown) => alive && !cached && setError(errText(t, e, t.logs.couldNotLoad)));
    return () => {
      alive = false;
    };
    // The language is read when a load fails; a change of language does not need a refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const defs = useMemo(() => new Map((h?.exercises ?? []).map((e) => [e.id, e])), [h]);

  // Exercises that have at least one weighted log, most-logged first; anchors lead on ties.
  const logged = useMemo(() => {
    if (!h) return [];
    const count = new Map<string, number>();
    for (const w of h.workouts) for (const l of w.logs) if (l.weight !== null) count.set(l.exerciseId, (count.get(l.exerciseId) ?? 0) + 1);
    return [...count.entries()]
      .map(([id, n]) => ({ def: defs.get(id), n }))
      .filter((x): x is { def: ExerciseDef; n: number } => !!x.def && x.def.load !== 'bodyweight' && x.def.scheme !== 'distance')
      .sort((a, b) => Number(b.def.role === 'anchor') - Number(a.def.role === 'anchor') || b.n - a.n);
  }, [h, defs]);

  const current = exId ? defs.get(exId) : logged[0]?.def;

  const series = useMemo(() => {
    if (!h || !current) return [];
    const rows = [...h.workouts]
      .reverse()
      .flatMap((w) => {
        const l = w.logs.find((x) => x.exerciseId === current.id);
        if (!l) return [];
        const top = topWeight(current, l);
        const first = [...l.sets].sort((a, b) => a.idx - b.idx)[0];
        if (top === null || !first?.reps) return [];
        const conv = sys === 'imperial' ? kgToLb : (x: number) => x;
        return [{ iso: w.finishedAt ?? w.startedAt, top: conv(top), e1rm: conv(e1rm(top, first.reps)) }];
      });
    const labels = axisLabels(t, rows.map((r) => r.iso));
    return rows.map((r, i) => ({ ...r, date: labels[i]! }));
  }, [h, current, t, sys]);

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
            <button type="button" className="btn-line" disabled={!h?.workouts.length} onClick={() => h && download('lightweight-log.csv', 'text/csv', toCsv(h))}>
              <Icon name="download" /> CSV
            </button>
            <button
              type="button"
              className="btn-line"
              disabled={!h?.workouts.length}
              onClick={() => h && download('lightweight-log.json', 'application/json', JSON.stringify(toJsonExport(h), null, 2))}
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
                <h2 id="prog-h" className="disp">
                  {t.logs.progress(current?.nameEn ?? '—')}
                </h2>
                <div className="ex-select" role="group" aria-label={t.logs.exercise}>
                  {logged.map(({ def }) => (
                    <button key={def.id} type="button" aria-pressed={def.id === current?.id} onClick={() => setExId(def.id)}>
                      {def.nameEn}
                    </button>
                  ))}
                </div>
                {series.length < 2 ? (
                  <p className="muted">
                    {t.logs.twoSessions} {series.length === 1 ? t.logs.firstOne(`${showW(series[0]!.top)} ${unit}`) : ''}
                  </p>
                ) : (
                  <>
                    <div className="chart-box">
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
                          <Tooltip content={<Tip unit={unit} fmt={showW} />} cursor={{ stroke: MUTED, strokeWidth: 1 }} />
                          <Line
                            type="linear" dataKey="e1rm" name={t.logs.e1rm} stroke={MUTED} strokeWidth={2} strokeDasharray="5 5" dot={false}
                            activeDot={{ r: 4, fill: MUTED, stroke: '#0b0a09', strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, t.logs.e1rmShort, MUTED, 11, 500)}
                          />
                          <Line
                            type="linear" dataKey="top" name={t.logs.topSet} stroke={RED} strokeWidth={2}
                            dot={{ r: 4, fill: RED, stroke: '#0b0a09', strokeWidth: 2 }}
                            activeDot={{ r: 6, fill: RED, stroke: '#0b0a09', strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, showW(series[series.length - 1]!.top), '#e9e1cd', 13, 900)}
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
                  {t.logs.volumeTitle}
                </h2>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volumes} margin={{ top: 12, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}${t.unit.thousands}` : String(v))} />
                      <Tooltip
                        cursor={{ fill: 'rgba(233,225,205,0.08)' }}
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
                      <th>{t.logs.th.week}</th>
                      <th>{t.logs.th.time}</th>
                      <th>{t.logs.th.exercises}</th>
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
                            <td className="num">{w.week}</td>
                            <td className="num">{w.finishedAt ? fmtClock((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000) : '—'}</td>
                            <td className="num">{w.logs.length}</td>
                            <td className="num">{showW(toW(workoutVolume(h, w, defs)))}</td>
                          </tr>
                          {isOpen && (
                            <tr>
                              <td colSpan={6} className="detail">
                                <ul>
                                  {[...w.logs]
                                    .sort((a, b) => (defs.get(a.exerciseId)?.position ?? 0) - (defs.get(b.exerciseId)?.position ?? 0))
                                    .map((l) => {
                                      const def = defs.get(l.exerciseId);
                                      return (
                                        <li key={l.exerciseId}>
                                          <span>
                                            {def?.slot} {def?.nameEn ?? l.exerciseId}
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
