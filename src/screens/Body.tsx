import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fmtDate, fmtKg, parseNumber } from '../../shared/format';
import type { BodyField } from '../../shared/types';
import { Header } from '../components/Header';
import { MetricChart, type Point, trendOver } from '../components/MetricChart';
import { Tabs } from '../components/Tabs';
import { api, ApiError, type BodyEntry } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import grain from '../assets/dither/grain-w-50.png';

// A front-view figure, drawn symmetric by construction: the right half as (dx, y) from the
// centre line, mirrored for the left. Built for a lifter — delts wide, waist in, quads full.
const CX = 190;
const HALF: [number, number][] = [
  [0, 14], [12, 16], [18, 25], [19, 39], [16, 51], [10, 60],
  [9, 68], [14, 76],
  [32, 82], [50, 88], [65, 100], [72, 115],
  [76, 134], [77, 152], [72, 170],
  [69, 186], [71, 204], [67, 220], [59, 232],
  [53, 228], [54, 208], [51, 188], [47, 166], [45, 146],
  [42, 138], [39, 152], [32, 176], [28, 196],
  [32, 214], [40, 232], [43, 250],
  [50, 268], [48, 292], [42, 314],
  [36, 332], [34, 346],
  [39, 362], [36, 386],
  [28, 408], [30, 420], [36, 426], [34, 434],
  [12, 434], [12, 420], [15, 396], [13, 368], [11, 340], [11, 312], [9, 286], [5, 262], [0, 256],
];
const BODY = (() => {
  const right = HALF.map(([dx, y]) => `${CX + dx} ${y}`);
  const left = [...HALF].reverse().slice(1, -1).map(([dx, y]) => `${CX - dx} ${y}`);
  return `M${[...right, ...left].join(' L')} Z`;
})();

/** Wide enough for "104.5 cm" with its label above it. */
const BOX_W = 96;
const BOX_H = 46;

const POINTS: { field: BodyField; label: string; x: number; y: number; side: 'l' | 'r' }[] = [
  { field: 'neck', label: 'Neck', x: CX, y: 70, side: 'r' },
  { field: 'chest', label: 'Chest', x: CX, y: 112, side: 'l' },
  { field: 'arm', label: 'Arm', x: CX + 74, y: 143, side: 'r' },
  { field: 'waist', label: 'Waist', x: CX, y: 194, side: 'l' },
  { field: 'hips', label: 'Hips', x: CX, y: 232, side: 'r' },
  { field: 'thigh', label: 'Thigh', x: CX - 30, y: 282, side: 'l' },
  { field: 'calf', label: 'Calf', x: CX + 36, y: 372, side: 'r' },
];

export const FIELD_LABELS: Record<BodyField, string> = {
  body_weight: 'Body weight',
  neck: 'Neck',
  chest: 'Chest',
  arm: 'Arm',
  waist: 'Waist',
  hips: 'Hips',
  thigh: 'Thigh',
  calf: 'Calf',
};

export const unitOfField = (f: BodyField) => (f === 'body_weight' ? 'kg' : 'cm');

/** Every reading of one measurement, oldest first. */
function seriesOf(entries: BodyEntry[], field: BodyField): Point[] {
  return entries
    .filter((e) => typeof e[field] === 'number')
    .map((e) => ({ at: e.measured_at, value: e[field] as number }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** iOS opens the keyboard only from inside the tap that asked for it. Focusing the parked
 *  field keeps it up while the editor mounts and claims focus for its own input. */
export function primeKeyboard() {
  (document.getElementById('kb-prime') as HTMLInputElement | null)?.focus();
}

export function BodyScreen() {
  const boot = useApp((s) => s.boot)!;
  const [entries, setEntries] = useState<BodyEntry[] | null>(null);
  const body = boot.body;
  const bw = body.body_weight;

  useEffect(() => {
    let alive = true;
    api
      .body()
      .then((r) => alive && setEntries(r.entries))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const weights = entries ? seriesOf(entries, 'body_weight') : [];
  const trend = trendOver(weights, 7);

  const open = (field: BodyField) => {
    primeKeyboard();
    navigate(`/profile/body/${field}`);
  };

  return (
    <>
      <Header />
      <main className="screen">
        <Tabs tab="body" />
        <section className="data-tab">
          <h1 className="sr-only">Body data</h1>

          <div className="bw">
            <div>
              <b className="disp">
                {bw ? fmtKg(bw.value) : 'X'}
                <small>kg</small>
              </b>
              <span>
                {bw ? `Body weight · ${fmtDate(bw.measuredAt)}` : 'Body weight · not logged yet'}
                {trend && (
                  <em className={trend.delta > 0 ? 'up' : trend.delta < 0 ? 'down' : ''}>
                    {trend.delta > 0 ? '+' : ''}
                    {fmtKg(trend.delta)} kg since {fmtDate(trend.since)}
                  </em>
                )}
              </span>
            </div>
            <button type="button" className="btn-line bone" onClick={() => open('body_weight')}>
              Log
            </button>
          </div>

          {weights.length > 1 && (
            <div className="bw-chart">
              <MetricChart points={weights} unit="kg" height={112} />
            </div>
          )}

          <div className="figure-wrap">
            <svg className="figure" viewBox="0 0 380 460" role="group" aria-label="Body measurements. Tap a point to log it.">
              <defs>
                <pattern id="grain-tile" width="48" height="48" patternUnits="userSpaceOnUse">
                  <image href={grain} width="48" height="48" />
                </pattern>
                <mask id="grain-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="380" height="460">
                  <rect width="380" height="460" fill="url(#grain-tile)" />
                </mask>
              </defs>
              <path d={BODY} className="body" mask="url(#grain-mask)" opacity="0.5" />
              <path d={BODY} fill="none" stroke="var(--fg)" strokeWidth="1.5" />
              {POINTS.map((p) => {
                const v = body[p.field];
                const tx = p.side === 'r' ? 380 - BOX_W - 2 : 2;
                return (
                  <g
                    key={p.field}
                    className={v ? 'pt' : 'pt empty'}
                    role="button"
                    tabIndex={0}
                    aria-label={`${p.label}: ${v ? `${fmtKg(v.value)} centimetres` : 'not logged'}. Log a new value.`}
                    onPointerDown={primeKeyboard}
                    onClick={() => open(p.field)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(p.field))}
                  >
                    <line className="guide" x1={p.x} y1={p.y} x2={p.side === 'r' ? tx : tx + BOX_W} y2={p.y} />
                    <circle cx={p.x} cy={p.y} r="5" />
                    <rect x={tx} y={p.y - BOX_H / 2} width={BOX_W} height={BOX_H} />
                    <text x={tx + 9} y={p.y - 6}>
                      {p.label}
                    </text>
                    <text className="v" x={tx + 9} y={p.y + 14}>
                      {v ? fmtKg(v.value) : 'X'}
                      {v && <tspan className="u"> cm</tspan>}
                    </text>
                  </g>
                );
              })}
            </svg>
            <p className="muted figure-note">Tap a point to log a new value; history is kept.</p>
          </div>
        </section>
      </main>
    </>
  );
}

/** One measurement, full screen: what it has done, and a field to add to it. */
export function MetricScreen({ field }: { field: BodyField }) {
  const patch = useApp((s) => s.patch);
  const [entries, setEntries] = useState<BodyEntry[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const unit = unitOfField(field);
  const max = field === 'body_weight' ? 400 : 300;

  useEffect(() => {
    let alive = true;
    api
      .body()
      .then((r) => alive && setEntries(r.entries))
      .catch(() => alive && setError('Could not load the history'));
    // The keyboard is already up from the tap that opened this screen; take it over.
    ref.current?.focus();
    return () => {
      alive = false;
    };
  }, [field]);

  const series = entries ? seriesOf(entries, field) : [];
  const last = series[series.length - 1];
  const week = trendOver(series, 7);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseNumber(text);
    if (v === null || v <= 0 || v > max) {
      setError(`Enter a number between 1 and ${max}, like 71.5`);
      return;
    }
    setBusy(true);
    try {
      const r = await api.addBody({ [field]: v });
      patch((b) => ({ ...b, body: r.summary }));
      toast(`${FIELD_LABELS[field]} saved`);
      navigate('/profile/body');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="screen">
        <div className="metric">
          <div className="metric-top">
            <button type="button" className="link back" onClick={() => navigate('/profile/body')}>
              ← Body
            </button>
            <h1 className="disp">{FIELD_LABELS[field]}</h1>
            <p className="metric-now">
              {last ? (
                <>
                  <b className="disp">
                    {fmtKg(last.value)}
                    <i>{unit}</i>
                  </b>
                  <span>{fmtDate(last.at)}</span>
                  {week && (
                    <em className={week.delta > 0 ? 'up' : week.delta < 0 ? 'down' : ''}>
                      {week.delta > 0 ? '+' : ''}
                      {fmtKg(week.delta)} {unit} since {fmtDate(week.since)}
                    </em>
                  )}
                </>
              ) : (
                <span>Nothing logged yet</span>
              )}
            </p>
            <MetricChart points={series} unit={unit} height={170} />
          </div>

          <form className="metric-form" onSubmit={submit}>
            <label className="big-in">
              <input
                ref={ref}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                placeholder="—"
                size={Math.max(2, text.length)}
                value={text}
                aria-label={`New ${FIELD_LABELS[field].toLowerCase()} in ${unit}`}
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setText(e.target.value.replace(/[^\d.,]/g, ''));
                  setError(null);
                }}
              />
              <span>{unit}</span>
            </label>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn-fill" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
