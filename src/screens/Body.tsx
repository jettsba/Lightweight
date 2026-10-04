import { useEffect, useMemo, useState } from 'react';
import { toast } from '../components/Pill';

import type { BodyField } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { MetricChart, type Point, trendOver } from '../components/MetricChart';
import { Tabs } from '../components/Tabs';
import { primeKeyboard, ValueSheet } from '../components/ValueSheet';
import { api, type BodyEntry } from '../lib/api';
import { type T, useT } from '../lib/i18n';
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

const POINTS: { field: BodyField; x: number; y: number; side: 'l' | 'r' }[] = [
  { field: 'neck', x: CX, y: 70, side: 'r' },
  { field: 'chest', x: CX, y: 112, side: 'l' },
  { field: 'arm', x: CX + 74, y: 143, side: 'r' },
  { field: 'waist', x: CX, y: 194, side: 'l' },
  { field: 'hips', x: CX, y: 232, side: 'r' },
  { field: 'thigh', x: CX - 30, y: 282, side: 'l' },
  { field: 'calf', x: CX + 36, y: 372, side: 'r' },
];

const unitOfField = (t: T, f: BodyField) => (f === 'body_weight' ? t.fmt.weightUnit : t.fmt.lengthUnit);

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
  const t = useT();

  // Opening a sheet raises the keyboard inside this very tap; the sheet then claims it.
  const open = (field: BodyField) => {
    primeKeyboard();
    setEditing(field);
  };

  async function save(value: number) {
    const r = await api.addBody({ [editing!]: value });
    patch((b) => ({ ...b, body: r.summary }));
    toast(t.body.saved(t.body.field[editing!]));
  }

  return (
    <>
      <Header />
      <main className="screen body-screen">
        <Tabs tab="body" />
        <section className="data-tab">
          <h1 className="sr-only">{t.body.sr}</h1>

          <div className="bw">
            <div>
              <b className="disp">
                {bw ? t.fmt.weightNum(bw.value) : 'X'}
                <small>{t.fmt.weightUnit}</small>
              </b>
              <span>{bw ? t.body.weightLine(t.fmt.date(bw.measuredAt)) : t.body.weightNone}</span>
            </div>
            <button type="button" className="btn-line bone" onClick={() => open('body_weight')}>
              {t.body.log}
            </button>
          </div>

          <div className="figure-wrap">
            <svg className="figure" viewBox="0 0 380 460" role="group" aria-label={t.body.figureAria}>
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
                const label = t.body.field[p.field];
                const tx = p.side === 'r' ? 380 - BOX_W - 2 : 2;
                return (
                  <g
                    key={p.field}
                    className={v ? 'pt' : 'pt empty'}
                    role="button"
                    tabIndex={0}
                    aria-label={t.body.pointAria(label, v ? `${t.fmt.lengthNum(v.value)} ${t.fmt.lengthUnit}` : null)}
                    onClick={() => open(p.field)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(p.field))}
                  >
                    <line className="guide" x1={p.x} y1={p.y} x2={p.side === 'r' ? tx : tx + BOX_W} y2={p.y} />
                    <circle cx={p.x} cy={p.y} r="5" />
                    <rect x={tx} y={p.y - BOX_H / 2} width={BOX_W} height={BOX_H} />
                    <text x={tx + 9} y={p.y - 6}>
                      {label}
                    </text>
                    <text className="v" x={tx + 9} y={p.y + 14}>
                      {v ? t.fmt.lengthNum(v.value) : 'X'}
                      {v && <tspan className="u"> {t.fmt.lengthUnit}</tspan>}
                    </text>
                  </g>
                );
              })}
            </svg>
            <p className="muted figure-note">{t.body.note}</p>
          </div>

          <button type="button" className="btn-line bone" style={{ width: '100%' }} onClick={() => navigate('/profile/body/history')}>
            {t.body.history}
            <Icon name="forward" />
          </button>
        </section>
      </main>

      <ValueSheet
        open={editing !== null}
        title={editing ? t.body.field[editing] : ''}
        hint={editing ? t.body.hint[editing] : ''}
        unit={editing ? unitOfField(t, editing) : t.fmt.weightUnit}
        kind={editing === 'body_weight' ? 'weight' : 'length'}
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
  const t = useT();

  return (
    <>
      <Header />
      <main className="screen narrow-screen">
        <button type="button" className="link back" onClick={() => navigate('/profile/body')}>
          {t.body.back}
        </button>
        <h1 className="section-h disp">{t.body.historyTitle}</h1>

        <section className="hist-block">
          <h2 className="disp">{t.body.field.body_weight}</h2>
          <TrendLine points={weights} trend={wTrend} unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} />
          <MetricChart points={weights} unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} height={180} />
        </section>

        <section className="hist-block">
          <h2 className="disp">{t.body.measurements}</h2>
          <div className="ex-select" role="group" aria-label={t.body.measurement}>
            {MEASUREMENTS.map((f) => (
              <button key={f} type="button" aria-pressed={f === field} onClick={() => setField(f)}>
                {t.body.field[f]}
              </button>
            ))}
          </div>
          <TrendLine points={series} trend={mTrend} unit={t.fmt.lengthUnit} fmt={t.fmt.lengthNum} />
          <MetricChart points={series} unit={t.fmt.lengthUnit} fmt={t.fmt.lengthNum} height={180} />
        </section>
      </main>
    </>
  );
}

function TrendLine({ points, trend, unit, fmt }: { points: Point[]; trend: { delta: number; since: string } | null; unit: string; fmt: (n: number) => string }) {
  const last = points[points.length - 1];
  const t = useT();
  if (!last) return <p className="muted hist-now">{t.body.nothing}</p>;
  return (
    <p className="hist-now">
      <b className="disp">
        {fmt(last.value)}
        <i>{unit}</i>
      </b>
      <span>{t.fmt.date(last.at)}</span>
      {trend && (
        <em className={trend.delta > 0 ? 'up' : trend.delta < 0 ? 'down' : ''}>
          {t.body.since(`${trend.delta > 0 ? '+' : ''}${fmt(trend.delta)}`, unit, t.fmt.shortDate(trend.since))}
        </em>
      )}
    </p>
  );
}
