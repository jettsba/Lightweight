import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { fmtDate, fmtKg } from '../../shared/format';
import type { BodyField } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { MetricChart, type Point, trendOver } from '../components/MetricChart';
import { Tabs } from '../components/Tabs';
import { primeKeyboard, ValueSheet } from '../components/ValueSheet';
import { api, type BodyEntry } from '../lib/api';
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

const unitOfField = (f: BodyField) => (f === 'body_weight' ? 'kg' : 'cm');
const hintFor = (f: BodyField) => `Enter new ${FIELD_LABELS[f].toLowerCase()} value`;

/** Every reading of one measurement, oldest first. */
function seriesOf(entries: BodyEntry[], field: BodyField): Point[] {
  return entries
    .filter((e) => typeof e[field] === 'number')
    .map((e) => ({ at: e.measured_at, value: e[field] as number }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

function useEntries(): [BodyEntry[] | null, (e: BodyEntry[]) => void] {
  const [entries, setEntries] = useState<BodyEntry[] | null>(null);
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
  return [entries, setEntries];
}

export function BodyScreen() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  const [editing, setEditing] = useState<BodyField | null>(null);
  const body = boot.body;
  const bw = body.body_weight;

  // Opening a sheet raises the keyboard inside this very tap; the sheet then claims it.
  const open = (field: BodyField) => {
    primeKeyboard();
    setEditing(field);
  };

  async function save(value: number) {
    const r = await api.addBody({ [editing!]: value });
    patch((b) => ({ ...b, body: r.summary }));
    toast(`${FIELD_LABELS[editing!]} saved`);
  }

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
              <span>{bw ? `Body weight · ${fmtDate(bw.measuredAt)}` : 'Body weight · not logged yet'}</span>
            </div>
            <button type="button" className="btn-line bone" onClick={() => open('body_weight')}>
              Log
            </button>
          </div>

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

          <button type="button" className="btn-line bone" style={{ width: '100%' }} onClick={() => navigate('/profile/body/history')}>
            History · charts
            <Icon name="forward" />
          </button>
        </section>
      </main>

      <ValueSheet
        open={editing !== null}
        title={editing ? FIELD_LABELS[editing] : ''}
        hint={editing ? hintFor(editing) : ''}
        unit={editing ? unitOfField(editing) : 'kg'}
        initial={editing ? (body[editing]?.value ?? null) : null}
        max={editing === 'body_weight' ? 400 : 300}
        onSubmit={save}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

const MEASUREMENTS: BodyField[] = ['chest', 'arm', 'waist', 'hips', 'thigh', 'calf', 'neck'];

/** Everything charted, on the page you go to when you want to look rather than log. */
export function BodyHistoryScreen() {
  const [entries] = useEntries();
  const [field, setField] = useState<BodyField>('chest');

  const weights = useMemo(() => (entries ? seriesOf(entries, 'body_weight') : []), [entries]);
  const series = useMemo(() => (entries ? seriesOf(entries, field) : []), [entries, field]);
  const wTrend = trendOver(weights, 7);
  const mTrend = trendOver(series, 7);

  return (
    <>
      <Header />
      <main className="screen">
        <button type="button" className="link back" onClick={() => navigate('/profile/body')}>
          ← Body
        </button>
        <h1 className="section-h disp">History</h1>

        <section className="hist-block">
          <h2 className="disp">Body weight</h2>
          <TrendLine points={weights} trend={wTrend} unit="kg" />
          <MetricChart points={weights} unit="kg" height={180} />
        </section>

        <section className="hist-block">
          <h2 className="disp">Measurements</h2>
          <div className="ex-select" role="group" aria-label="Measurement">
            {MEASUREMENTS.map((f) => (
              <button key={f} type="button" aria-pressed={f === field} onClick={() => setField(f)}>
                {FIELD_LABELS[f]}
              </button>
            ))}
          </div>
          <TrendLine points={series} trend={mTrend} unit="cm" />
          <MetricChart points={series} unit="cm" height={180} />
        </section>
      </main>
    </>
  );
}

function TrendLine({ points, trend, unit }: { points: Point[]; trend: { delta: number; since: string } | null; unit: string }) {
  const last = points[points.length - 1];
  if (!last) return <p className="muted hist-now">Nothing logged yet.</p>;
  return (
    <p className="hist-now">
      <b className="disp">
        {fmtKg(last.value)}
        <i>{unit}</i>
      </b>
      <span>{fmtDate(last.at)}</span>
      {trend && (
        <em className={trend.delta > 0 ? 'up' : trend.delta < 0 ? 'down' : ''}>
          {trend.delta > 0 ? '+' : ''}
          {fmtKg(trend.delta)} {unit} since {fmtDate(trend.since)}
        </em>
      )}
    </p>
  );
}
