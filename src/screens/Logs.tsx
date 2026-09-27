import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { topWeight } from '../../shared/achievements';
import { fmtDate, fmtDuration, fmtKg, fmtShortDate } from '../../shared/format';
import { e1rm, volumeOf } from '../../shared/progression';
import type { ExerciseDef, History, HistoryWorkout } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api, ApiError } from '../lib/api';
import { Link } from '../lib/router';

const AXIS = { fill: '#aaa294', fontSize: 12, fontFamily: 'Tektur Variable, sans-serif', letterSpacing: '0.05em' };
const GRID = 'rgba(233,225,205,0.12)';
const RED = '#ef4a3c';
const MUTED = '#aaa294';

function bodyWeightAt(h: History, iso: string): number | null {
  let v: number | null = null;
  for (const b of h.bodyWeights) if (b.measuredAt <= iso) v = b.value;
  return v ?? h.bodyWeights[0]?.value ?? null;
}

function workoutVolume(h: History, w: HistoryWorkout, defs: Map<string, ExerciseDef>): number {
  const bw = bodyWeightAt(h, w.finishedAt ?? w.startedAt);
  return w.logs.reduce((sum, l) => {
    const def = defs.get(l.exerciseId);
    return def ? sum + volumeOf(def, l, bw) : sum;
  }, 0);
}

function setsText(def: ExerciseDef | undefined, l: HistoryWorkout['logs'][number]): string {
  const parts = [...l.sets]
    .sort((a, b) => a.idx - b.idx)
    .map((s) => (def?.scheme === 'distance' ? `${s.distance ?? '—'} m` : String(s.reps ?? '—')));
  return parts.join(' · ') + (l.dropReps !== null ? ` + drop ${l.dropReps}` : '');
}

/** Two sessions on one day must not share an axis label, or the chart stops telling them apart. */
function axisLabels(isos: string[]): string[] {
  const days = isos.map((i) => fmtShortDate(i));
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

function toCsv(h: History): string {
  const defs = new Map(h.exercises.map((e) => [e.id, e]));
  const rows = [['date', 'day', 'week', 'exercise', 'set', 'weight_kg', 'load', 'reps', 'distance_m', 'feeling', 'drop_weight', 'drop_reps']];
  for (const w of [...h.workouts].reverse()) {
    for (const l of w.logs) {
      const def = defs.get(l.exerciseId);
      for (const s of [...l.sets].sort((a, b) => a.idx - b.idx)) {
        rows.push([
          (w.finishedAt ?? w.startedAt).slice(0, 10), w.dayCode, String(w.week), def?.nameEn ?? l.exerciseId, String(s.idx + 1),
          s.weight === null ? '' : String(s.weight), def?.load ?? '', s.reps === null ? '' : String(s.reps),
          s.distance === null ? '' : String(s.distance), l.feeling ?? '', s.idx === 0 && l.dropWeight !== null ? String(l.dropWeight) : '',
          s.idx === 0 && l.dropReps !== null ? String(l.dropReps) : '',
        ]);
      }
    }
  }
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(',')).join('\n');
}

function Tip({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number }[]; label?: string; unit: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <span>{label}</span>
      {payload.map((p) => (
        <span key={p.name} style={{ display: 'block', marginTop: 4 }}>
          {p.name} <b>{fmtKg(p.value)} {unit}</b>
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

export function Logs() {
  const [h, setH] = useState<History | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exId, setExId] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api
      .history()
      .then(setH)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : 'Could not load the logs'));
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
        return [{ iso: w.finishedAt ?? w.startedAt, top, e1rm: e1rm(top, first.reps) }];
      });
    const labels = axisLabels(rows.map((r) => r.iso));
    return rows.map((r, i) => ({ ...r, date: labels[i]! }));
  }, [h, current]);

  const volumes = useMemo(() => {
    if (!h) return [];
    const rows = [...h.workouts].reverse().map((w) => ({ iso: w.finishedAt ?? w.startedAt, day: w.dayCode, volume: workoutVolume(h, w, defs) }));
    const labels = axisLabels(rows.map((r) => r.iso));
    return rows.map((r, i) => ({ ...r, date: labels[i]! }));
  }, [h, defs]);

  if (error) {
    return (
      <>
        <Header />
        <main className="screen">
          <div className="center-note">
            <h2 className="disp">Logs didn’t load</h2>
            <p>{error}</p>
          </div>
        </main>
      </>
    );
  }

  const total = volumes.reduce((s, v) => s + v.volume, 0);
  const minutes = h ? h.workouts.reduce((s, w) => s + (w.finishedAt ? (Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000 : 0), 0) : 0;
  const unit = current?.load === 'per_side' ? 'kg / side' : current?.load === 'added' ? 'kg added' : 'kg';

  return (
    <>
      <Header />
      <main className="screen">
        <div className="logs-top">
          <div>
            <Link to="/profile/data" className="link" style={{ paddingLeft: 0 }}>
              ← Data
            </Link>
            <h1 className="disp">Logs</h1>
          </div>
          <div className="acts">
            <button type="button" className="btn-line" disabled={!h?.workouts.length} onClick={() => h && download('lightweight-log.csv', 'text/csv', toCsv(h))}>
              <Icon name="download" /> CSV
            </button>
            <button
              type="button"
              className="btn-line"
              disabled={!h?.workouts.length}
              onClick={() => h && download('lightweight-log.json', 'application/json', JSON.stringify(h, null, 2))}
            >
              <Icon name="download" /> JSON
            </button>
          </div>
        </div>

        {!h ? (
          <div aria-busy="true" style={{ display: 'grid', gap: 12 }}>
            <div className="sk" style={{ height: 70 }} />
            <div className="sk" style={{ height: 260 }} />
          </div>
        ) : h.workouts.length === 0 ? (
          <div className="center-note">
            <h2 className="disp">No workouts yet</h2>
            <p>Finish your first session and it lands here: every set, every weight, with charts once there are two.</p>
            <Link to="/" className="btn-line bone" style={{ justifySelf: 'center', textDecoration: 'none' }}>
              Go train
            </Link>
          </div>
        ) : (
          <>
            <div className="kpis">
              <div>
                <b className="disp">{h.workouts.length}</b>
                <span>Workouts</span>
              </div>
              <div>
                <b className="disp">{fmtDuration(minutes * 60)}</b>
                <span>Time trained</span>
              </div>
              <div>
                <b className="disp">{Math.round(total / 1000)}</b>
                <span>Tonnes moved</span>
              </div>
              <div>
                <b className="disp">{h.workouts.reduce((s, w) => s + w.logs.reduce((a, l) => a + l.sets.filter((x) => x.reps !== null || x.distance !== null).length, 0), 0)}</b>
                <span>Sets logged</span>
              </div>
            </div>

            <div className="logs-grid">
              <section className="panel" aria-labelledby="prog-h">
                <h2 id="prog-h" className="disp">
                  Progress · {current?.nameEn ?? '—'}
                </h2>
                <div className="ex-select" role="group" aria-label="Exercise">
                  {logged.map(({ def }) => (
                    <button key={def.id} type="button" aria-pressed={def.id === current?.id} onClick={() => setExId(def.id)}>
                      {def.nameEn}
                    </button>
                  ))}
                </div>
                {series.length < 2 ? (
                  <p className="muted">Two sessions of this exercise draw a line. {series.length === 1 ? `First one: ${fmtKg(series[0]!.top)} ${unit}.` : ''}</p>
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
                          <Tooltip content={<Tip unit={unit} />} cursor={{ stroke: MUTED, strokeWidth: 1 }} />
                          <Line
                            type="linear" dataKey="e1rm" name="Est. 1RM" stroke={MUTED} strokeWidth={2} strokeDasharray="5 5" dot={false}
                            activeDot={{ r: 4, fill: MUTED, stroke: '#0b0a09', strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, '1RM', MUTED, 11, 500)}
                          />
                          <Line
                            type="linear" dataKey="top" name="Top set" stroke={RED} strokeWidth={2}
                            dot={{ r: 4, fill: RED, stroke: '#0b0a09', strokeWidth: 2 }}
                            activeDot={{ r: 6, fill: RED, stroke: '#0b0a09', strokeWidth: 2 }} isAnimationActive={false}
                            label={endLabel(series.length, fmtKg(series[series.length - 1]!.top), '#e9e1cd', 13, 900)}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="chart-legend">
                      <span>
                        <i />
                        Top set, {unit}
                      </span>
                      <span>
                        <i className="dash" />
                        Estimated 1RM (Epley)
                      </span>
                    </p>
                  </>
                )}
              </section>

              <section className="panel" aria-labelledby="vol-h">
                <h2 id="vol-h" className="disp">
                  Volume per workout, kg
                </h2>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volumes} margin={{ top: 12, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
                      <Tooltip
                        cursor={{ fill: 'rgba(233,225,205,0.08)' }}
                        content={({ active, payload }) =>
                          active && payload?.[0] ? (
                            <div className="chart-tip">
                              <span>
                                {String((payload[0].payload as { date: string }).date)} · day {String((payload[0].payload as { day: string }).day)}
                              </span>
                              <b>{fmtKg(Number(payload[0].value))} kg</b>
                            </div>
                          ) : null
                        }
                      />
                      <Bar dataKey="volume" name="Volume" fill={RED} isAnimationActive={false} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="chart-legend">Sets × reps × load. Lever machines count both sides; added-weight lifts include body weight when it is logged.</p>
              </section>
            </div>

            <section className="panel" aria-labelledby="table-h" style={{ marginTop: 30 }}>
              <h2 id="table-h" className="disp">
                Every workout
              </h2>
              <div className="table-wrap">
                <table className="log">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Day</th>
                      <th>Week</th>
                      <th>Time</th>
                      <th>Exercises</th>
                      <th>Volume</th>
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
                            <td>{fmtDate(w.finishedAt ?? w.startedAt)}</td>
                            <td className="day-cell disp">{w.dayCode}</td>
                            <td className="num">{w.week}</td>
                            <td className="num">{w.finishedAt ? fmtDuration((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000) : '—'}</td>
                            <td className="num">{w.logs.length}</td>
                            <td className="num">{fmtKg(workoutVolume(h, w, defs))}</td>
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
                                            {l.feeling && <span className={l.feeling === 'heavy' ? 'red' : ''}> · {l.feeling}</span>}
                                            {l.prevWeight !== null && l.weight !== null && l.weight !== l.prevWeight && (
                                              <span className={l.weight > l.prevWeight ? '' : 'red'}> · {fmtKg(l.prevWeight)} → {fmtKg(l.weight)}</span>
                                            )}
                                          </span>
                                          <span className="num">
                                            {l.weight !== null ? `${fmtKg(l.weight)} kg · ` : ''}
                                            {setsText(def, l)}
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
          </>
        )}
      </main>
    </>
  );
}
