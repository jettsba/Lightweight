import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../components/Pill';

import type { BodyField, Sex } from '../../shared/types';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { MetricChart, type Point, trendOver } from '../components/MetricChart';
import { ADONIS_GOAL, adonisSeries, fatSeries, leanSeries } from '../../shared/body';
import { CX, figureFactors, figurePath, figurePoints } from '../../shared/figure';
import { Tabs } from '../components/Tabs';
import { primeKeyboard, ValueSheet } from '../components/ValueSheet';
import { api, type BodyEntry, useBodyEntries } from '../lib/api';
import { csv, download } from '../lib/download';
import { cmToIn, kgToLb, useUnits } from '../lib/units';
import { type T, useT } from '../lib/i18n';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';
import grain from '../assets/dither/grain-w-50.png';

/** The figure's drawing area, before it grows into a tall screen. */
const FIG_W = 380;
const FIG_H = 460;

/** Wide enough for "104.5 cm" with its label above it, tall enough for a thumb. */
const BOX_W = 100;
const BOX_H = 52;
/** The least air between two boxes on one side: they never touch, however close their dots. */
const BOX_GAP = 8;
/** The least on-screen size of a box, in pixels per drawing unit: a short browser window that
 *  shrinks the figure grows the boxes back to about what a phone shows when held by the width. */
const BOX_MIN_SCALE = 0.85;
/** How far the boxes may step out from the figure when the screen has width to spare. */
const BOX_SHIFT = 10;

/** Each box's centre on its side: at its dot's height, pushed down just enough to clear the one
 *  above it. The guide then bends from the dot to wherever its box landed. */
function boxRows(points: { field: BodyField; y: number; side: 'l' | 'r' }[], h = BOX_H): Map<BodyField, number> {
  const out = new Map<BodyField, number>();
  for (const side of ['l', 'r'] as const) {
    let floor = h / 2;
    for (const p of points.filter((q) => q.side === side).sort((a, b) => a.y - b.y)) {
      const y = Math.max(p.y, floor);
      out.set(p.field, y);
      floor = y + h + BOX_GAP;
    }
  }
  return out;
}

const unitOfField = (t: T, f: BodyField) => (f === 'body_weight' ? t.fmt.weightUnit : t.fmt.lengthUnit);

/** Every reading of one measurement, oldest first. */
function seriesOf(entries: BodyEntry[], field: BodyField): Point[] {
  return entries
    .filter((e) => typeof e[field] === 'number')
    .map((e) => ({ at: e.measured_at, value: e[field] as number }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Display-unit scales for the chart axes: stored values are kg and cm. */
function useScales() {
  const sys = useUnits((s) => s.sys);
  const id = (n: number) => n;
  return { weight: sys === 'imperial' ? kgToLb : id, length: sys === 'imperial' ? cmToIn : id };
}

const fmtPct = (n: number) => String(Math.round(n * 10) / 10);
const fmtRatio = (n: number) => n.toFixed(2);

/** Body fat and lean mass from the readings and the profile; `missing` names what the profile
 *  still needs before there is anything to work out. */
function useFat(entries: BodyEntry[] | null) {
  const cm = useApp((s) => s.boot?.profile.height ?? null);
  const sex = useApp((s) => s.boot?.profile.sex ?? null);
  const fat = useMemo(() => (entries && cm && sex ? fatSeries(entries, sex, cm) : []), [entries, cm, sex]);
  const lean = useMemo(() => (entries && cm && sex ? leanSeries(entries, sex, cm) : []), [entries, cm, sex]);
  const missing = !cm && !sex ? 'both' : !cm ? 'height' : !sex ? 'sex' : null;
  // Fat-free mass index: lean kg over height in metres squared, from the latest lean mass.
  const last = lean[lean.length - 1];
  const ffmi = last && cm ? (last.value / (cm / 100) ** 2).toFixed(1) : null;
  return { fat, lean, missing, ffmi, female: sex === 'f' } as const;
}

type FatView = 'fat' | 'lean';

/** What is missing before body fat or lean mass can be worked out: the profile first, then the readings. */
function fatWhy(t: T, data: ReturnType<typeof useFat>, view: FatView): string {
  if (data.missing) return t.body.needProfile(t.body.needWhat[data.missing]);
  return view === 'fat' ? t.body.fatEmpty(data.female) : t.body.leanEmpty(data.female);
}

/** Body fat or lean mass over time; without a height or a sex, the placeholder and a pointer
 *  to the profile. */
function FatChart({ data, view, height }: { data: ReturnType<typeof useFat>; view: FatView; height: number | 'fill' }) {
  const t = useT();
  const sc = useScales();
  const stub = data.missing ? t.body.needProfile(t.body.needWhat[data.missing]) : undefined;
  // Derived numbers: no points means the readings behind them fall short, not that none exist.
  const empty = t.body.oneReading;
  return view === 'fat' ? (
    <MetricChart points={data.fat} unit="%" fmt={fmtPct} height={height} stub={stub} empty={empty} />
  ) : (
    <MetricChart points={data.lean} unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} scale={sc.weight} height={height} stub={stub} empty={empty} />
  );
}

/** Which way a number went: up, down, or holding (a plateau). */
function TrendIcon({ trend, tone }: { trend: number; tone?: boolean }) {
  const d = trend > 0 ? 'M3 13 L13 3 M6 3 H13 V10' : trend < 0 ? 'M3 3 L13 13 M13 6 V13 H6' : 'M2 8 H13 M9 4 L13 8 L9 12';
  return (
    <svg className={tone ? `trend-ic ${trend > 0 ? 'up' : trend < 0 ? 'down' : ''}` : 'trend-ic'} viewBox="0 0 16 16" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** A card under the weight chart on the body tab: the name, the latest value, the week's change
 *  and what the number means, the formula first. */
function Stat({
  title, info, points, unit, fmt, round, why,
}: {
  title: string;
  info: { head: string; body: string };
  points: Point[];
  unit: string;
  fmt: (n: number) => string;
  round: number;
  /** Why there is no number yet, behind a (?) beside the dash. */
  why: string;
}) {
  const t = useT();
  const last = points[points.length - 1];
  const trend = trendOver(points, 7, round);
  return (
    <div className="bw-stat">
      <span className="bw-stat-l">{title}</span>
      <b className="disp">
        {last ? fmt(last.value) : '—'}
        {last ? unit === '%' ? '%' : <small>{unit}</small> : <InfoTip name={title} text={why} why />}
      </b>
      <em className={trend === null ? '' : trend > 0 ? 'up' : trend < 0 ? 'down' : ''}>
        {trend === null ? (
          '\u00a0'
        ) : (
          <>
            <TrendIcon trend={trend} />
            {weekly(t, trend, unit, fmt)}
          </>
        )}
      </em>
      <p className="bw-stat-i">
        <span>{info.head}</span>
        <br />
        {info.body}
      </p>
    </div>
  );
}

/** "−0.3% за неделю", "+0.2 кг за неделю": the sign always shown, a percent sign kept on the number. */
function weekly(t: T, trend: number, unit: string, fmt: (n: number) => string, period: 'week' | 'month' = 'week') {
  const delta = `${trend > 0 ? '+' : trend < 0 ? '−' : '±'}${fmt(Math.abs(trend))}${unit === '%' ? '%' : ''}`;
  const u = unit === '%' ? '' : unit;
  return period === 'week' ? t.body.perWeek(delta, u) : t.body.perMonth(delta, u);
}

/** An (i) beside a heading that explains the number on hover, or on a tap on a phone. */
function InfoTip({ name, text, why }: { name: string; text: string; why?: boolean }) {
  const t = useT();
  return (
    <span className="info-tip">
      <button type="button" className="c-info" aria-label={why ? t.body.whyAria(name) : t.body.infoAria(name)}>
        <span aria-hidden="true">{why ? '?' : 'i'}</span>
      </button>
      <span className="info-pop" role="tooltip">
        {text}
      </span>
    </span>
  );
}

const EXPORT_FIELDS: BodyField[] = ['body_weight', 'neck', 'shoulders', 'chest', 'arm', 'waist', 'hips', 'thigh', 'calf'];
const csvHead = (f: BodyField) => (f === 'body_weight' ? 'body_weight_kg' : `${f}_cm`);

type ExportProfile = { height: number | null; sex: Sex | null };
const DERIVED = ['body_fat_pct', 'lean_mass_kg', 'adonis_index'] as const;
type Derived = Partial<Record<(typeof DERIVED)[number], number>>;

/** The worked-out numbers, on the row whose reading moved them: body fat and lean mass need the
 *  height and sex from the profile, the Adonis index only shoulders and waist. */
function derivedByTime(entries: BodyEntry[], p: ExportProfile): Map<string, Derived> {
  const out = new Map<string, Derived>();
  const put = (pts: Point[], key: keyof Derived, digits: number) => {
    for (const pt of pts) out.set(pt.at, { ...out.get(pt.at), [key]: Number(pt.value.toFixed(digits)) });
  };
  if (p.height && p.sex) {
    put(fatSeries(entries, p.sex, p.height), 'body_fat_pct', 1);
    put(leanSeries(entries, p.sex, p.height), 'lean_mass_kg', 2);
  }
  put(adonisSeries(entries), 'adonis_index', 3);
  return out;
}

const byTime = (entries: BodyEntry[]) => [...entries].sort((a, b) => a.measured_at.localeCompare(b.measured_at));

/** Oldest first, canonical units (kg, cm) whatever the screen shows — same rule as the journal. */
function bodyCsv(entries: BodyEntry[], p: ExportProfile): string {
  const derived = derivedByTime(entries, p);
  const rows = [['measured_at', ...EXPORT_FIELDS.map(csvHead), ...DERIVED]];
  for (const e of byTime(entries)) {
    const d = derived.get(e.measured_at) ?? {};
    rows.push([
      e.measured_at,
      ...EXPORT_FIELDS.map((f) => (typeof e[f] === 'number' ? String(e[f]) : '')),
      ...DERIVED.map((k) => (d[k] === undefined ? '' : String(d[k]))),
    ]);
  }
  return csv(rows);
}

function bodyJson(entries: BodyEntry[], p: ExportProfile) {
  const derived = derivedByTime(entries, p);
  return {
    units: { weight: 'kg', length: 'cm' },
    // What body fat and lean mass were worked out from: the Navy formula needs both.
    profile: { height_cm: p.height, sex: p.sex },
    entries: byTime(entries).map((e) => {
      const out: Record<string, string | number> = { measured_at: e.measured_at };
      for (const f of EXPORT_FIELDS) if (typeof e[f] === 'number') out[f] = e[f] as number;
      return { ...out, ...derived.get(e.measured_at) };
    }),
  };
}

export function BodyScreen() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  const [editing, setEditing] = useState<BodyField | null>(null);
  const body = boot.body;
  const bw = body.body_weight;
  const t = useT();
  const sc = useScales();
  // The weight line beside the figure on a wide screen; a phone keeps to the figure.
  // Cached across the tabs; a save drops it and this fetches again (see cache.ts).
  const read = useBodyEntries();
  const entries = read.data ?? null;
  // The fat and lean line sits above the figure and squeezes it: the page waits for the readings
  // rather than draw without the line and jump when it lands.
  const wait = !entries && !read.error;
  const weights = useMemo(() => (entries ? seriesOf(entries, 'body_weight') : []), [entries]);
  const fat = useFat(entries);
  // The figure leans a little towards the person's own girths, from the latest of each.
  // A woman's figure when the profile says so, a man's otherwise.
  const sex = boot.profile.sex ?? 'm';
  const shape = useMemo(() => {
    const f = figureFactors(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v?.value])), sex);
    return { path: figurePath(f, sex), points: figurePoints(f, sex) };
  }, [body, sex]);
  // A phone's figure is held by the width; when the screen leaves height to spare, the figure
  // grows into it (up to 15%) rather than floating in empty space above and below.
  const figRef = useRef<SVGSVGElement>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = figRef.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width > 0 && height > 0) setArea((a) => (a && a.w === width && a.h === height ? a : { w: width, h: height }));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const grow = area ? Math.min(1.15, Math.max(1, (area.h / area.w) * (FIG_W / FIG_H))) : 1;
  const figH = FIG_H * grow;
  // Held by the height instead (a browser's short window), the drawing would shrink boxes and
  // all: the view widens to the screen, the figure stays centred, and the boxes keep a size
  // a thumb and an eye can use, stepping a little out from the figure into the spare width.
  const px = area ? Math.min(area.w / FIG_W, area.h / figH) : 1;
  const pad = area ? Math.max(0, (area.w / px - FIG_W) / 2) : 0;
  const shift = Math.min(BOX_SHIFT, pad);
  const k = Math.max(1, Math.min(BOX_MIN_SCALE / px, (BOX_W - shift + pad) / BOX_W));
  const boxW = BOX_W * k;
  // The dot rides on the grown figure; its box stays at the edge.
  const dots = useMemo(() => shape.points.map((pt) => ({ ...pt, x: CX + (pt.x - CX) * grow, y: pt.y * grow })), [shape, grow]);
  const rows = useMemo(() => boxRows(dots, BOX_H * k), [dots, k]);
  const lastFat = fat.fat[fat.fat.length - 1];
  const lastLean = fat.lean[fat.lean.length - 1];
  // The same week-over-week direction the cards and the chart show, as a bare arrow on a phone.
  const fatTrend = trendOver(fat.fat, 7, 10);
  const leanTrend = trendOver(fat.lean, 7, 100);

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
        <section className={wait ? 'data-tab wait' : 'data-tab'}>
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

          <div className="bw-stats">
            <Stat title={t.body.fat} info={t.body.fatInfo} points={fat.fat} unit="%" fmt={fmtPct} round={10} why={fatWhy(t, fat, 'fat')} />
            <Stat
              title={t.body.leanTitle}
              info={{ head: t.body.leanInfo.head, body: t.body.leanInfo.body(fat.ffmi) }}
              points={fat.lean}
              unit={t.fmt.weightUnit}
              fmt={t.fmt.weightNum}
              round={100}
              why={fatWhy(t, fat, 'lean')}
            />
          </div>

          {/* A phone's version of the two cards: one line, and nothing when neither is known. */}
          {(lastFat || lastLean) && (
            <p className="bw-line">
              {lastLean && (
                <span>
                  <b className="disp">
                    {leanTrend !== null && <TrendIcon trend={leanTrend} tone />}
                    {t.fmt.weightNum(lastLean.value)}
                    <small>{t.fmt.weightUnit}</small>
                  </b>{' '}
                  {t.body.leanTitle}
                </span>
              )}
              {lastFat && (
                <span>
                  <b className="disp">
                    {fatTrend !== null && <TrendIcon trend={fatTrend} tone />}
                    {fmtPct(lastFat.value)}
                    <small>%</small>
                  </b>{' '}
                  {t.body.fatShort}
                </span>
              )}
            </p>
          )}

          <div className="bw-chart">
            <MetricChart points={weights} unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} scale={sc.weight} height="fill" />
          </div>

          <div className="figure-wrap">
            <svg ref={figRef} className="figure" viewBox={`${(-pad).toFixed(1)} 0 ${(FIG_W + 2 * pad).toFixed(1)} ${figH.toFixed(1)}`} role="group" aria-label={t.body.figureAria}>
              <defs>
                <pattern id="grain-tile" width="48" height="48" patternUnits="userSpaceOnUse">
                  <image href={grain} width="48" height="48" />
                </pattern>
                <mask id="grain-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="380" height="460">
                  <rect width="380" height="460" fill="url(#grain-tile)" />
                </mask>
              </defs>
              <g transform={`translate(${CX} 0) scale(${grow}) translate(${-CX} 0)`}>
                <path d={shape.path} className="body" mask="url(#grain-mask)" opacity="0.5" />
                <path d={shape.path} fill="none" stroke="var(--fg)" strokeWidth="1.5" />
              </g>
              {dots.map((p) => {
                const by = rows.get(p.field) ?? p.y;
                const v = body[p.field];
                const label = t.body.field[p.field];
                const tx = p.side === 'r' ? FIG_W - BOX_W - 2 + shift : BOX_W + 2 - shift - boxW;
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
                    <line className="guide" x1={p.x} y1={p.y} x2={p.side === 'r' ? tx : tx + boxW} y2={by} />
                    <circle cx={p.x} cy={p.y} r="5" />
                    <g transform={`translate(${tx.toFixed(1)} ${by.toFixed(1)}) scale(${k.toFixed(3)})`}>
                      <rect x={0} y={-BOX_H / 2} width={BOX_W} height={BOX_H} />
                      <text x={10} y={-7}>
                        {label}
                      </text>
                      <text className="v" x={10} y={16}>
                        {v ? t.fmt.lengthNum(v.value) : 'X'}
                        {v && <tspan className="u"> {t.fmt.lengthUnit}</tspan>}
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>
          </div>

          <button type="button" className="btn-line bone bw-history" onClick={() => navigate('/profile/body/history')}>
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

const MEASUREMENTS: BodyField[] = ['shoulders', 'chest', 'arm', 'waist', 'hips', 'thigh', 'calf', 'neck'];

/** Everything charted, on the page you go to when you want to look rather than log. */
export function BodyHistoryScreen() {
  const read = useBodyEntries();
  const entries = read.data ?? null;
  const [field, setField] = useState<BodyField>('chest');
  const sc = useScales();

  const weights = useMemo(() => (entries ? seriesOf(entries, 'body_weight') : []), [entries]);
  const series = useMemo(() => (entries ? seriesOf(entries, field) : []), [entries, field]);
  const wTrend = trendOver(weights, 7, 100);
  const mTrend = trendOver(series, 30);
  const fat = useFat(entries);
  const [fatView, setFatView] = useState<FatView>('fat');
  const fatPts = fatView === 'fat' ? fat.fat : fat.lean;
  const vs = useMemo(() => (entries ? adonisSeries(entries) : []), [entries]);
  const t = useT();
  const none = !entries?.length;
  const prof = { height: useApp((s) => s.boot?.profile.height ?? null), sex: useApp((s) => s.boot?.profile.sex ?? null) };

  return (
    <>
      <Header />
      <main className="screen hist-screen">
        <button type="button" className="link back" onClick={() => navigate('/profile/body')}>
          {t.body.back}
        </button>
        <div className="logs-top">
          <h1 className="disp">{t.body.historyTitle}</h1>
          <div className="acts">
            <button type="button" className="btn-line" disabled={none} onClick={() => entries && download('lightweight-body-log.csv', 'text/csv', bodyCsv(entries, prof))}>
              <Icon name="download" /> CSV
            </button>
            <button
              type="button"
              className="btn-line"
              disabled={none}
              onClick={() => entries && download('lightweight-body-log.json', 'application/json', JSON.stringify(bodyJson(entries, prof), null, 2))}
            >
              <Icon name="download" /> JSON
            </button>
          </div>
        </div>

        {/* Blank until the readings come, never empty charts that fill a moment later. */}
        <div className={entries || read.error ? 'hist-grid' : 'hist-grid wait'}>
          <section className="panel hist-block" aria-labelledby="hw-h">
            <h2 id="hw-h" className="disp">{t.body.field.body_weight}</h2>
            <TrendLine points={weights} trend={wTrend} period="week" unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} />
            <MetricChart points={weights} unit={t.fmt.weightUnit} fmt={t.fmt.weightNum} scale={sc.weight} height={260} />
          </section>

          <section className="panel hist-block" aria-labelledby="hb-h">
            <div className="hist-head">
              <h2 id="hb-h" className="disp">
                {fatView === 'fat' ? t.body.fat : t.body.leanTitle}
                <InfoTip name={fatView === 'fat' ? t.body.fat : t.body.leanTitle} text={fatView === 'fat' ? `${t.body.fatInfo.head} ${t.body.fatInfo.body}` : `${t.body.leanInfo.head} ${t.body.leanInfo.body(fat.ffmi)}`} />
              </h2>
              <span className="seg even" role="radiogroup" aria-label={t.body.chartPick}>
                {(['fat', 'lean'] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={fatView === v} onClick={() => setFatView(v)}>
                    {v === 'fat' ? t.body.fatShort : t.body.leanShort}
                  </button>
                ))}
              </span>
            </div>
            <TrendLine
              points={fatPts}
              trend={trendOver(fatPts, 7, fatView === 'fat' ? 10 : 100)}
              period="week"
              unit={fatView === 'fat' ? '%' : t.fmt.weightUnit}
              fmt={fatView === 'fat' ? fmtPct : t.fmt.weightNum}
            />
            <FatChart data={fat} view={fatView} height={260} />
          </section>

          <section className="panel hist-block" aria-labelledby="hm-h">
            <h2 id="hm-h" className="disp">{t.body.measurements}</h2>
            <TrendLine points={series} trend={mTrend} period="month" unit={t.fmt.lengthUnit} fmt={t.fmt.lengthNum} />
            <div className="meas-row">
              <MetricChart points={series} unit={t.fmt.lengthUnit} fmt={t.fmt.lengthNum} scale={sc.length} height={260} />
              <div className="field-select" role="group" aria-label={t.body.measurement}>
                {MEASUREMENTS.map((f) => (
                  <button key={f} type="button" aria-pressed={f === field} onClick={() => setField(f)}>
                    {t.body.field[f]}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="panel hist-block" aria-labelledby="hv-h">
            <h2 id="hv-h" className="disp">
              {t.body.vIndex}
              <InfoTip name={t.body.vIndex} text={t.body.vInfo} />
            </h2>
            <TrendLine points={vs} trend={trendOver(vs, 7, 100)} period="week" unit="" fmt={fmtRatio} />
            <MetricChart points={vs} unit="" fmt={fmtRatio} height={260} empty={t.body.oneReading} target={{ value: ADONIS_GOAL, label: `${t.body.vGoal} ${ADONIS_GOAL}` }} />
          </section>
        </div>
      </main>
    </>
  );
}

/** The latest number and its change over the period; a dash holds the line's place before
 *  anything is logged, so the chart under it never moves. A percent sign sits on the number. */
function TrendLine({
  points, trend, period, unit, fmt,
}: {
  points: Point[];
  trend: number | null;
  period: 'week' | 'month';
  unit: string;
  fmt: (n: number) => string;
}) {
  const last = points[points.length - 1];
  const t = useT();
  return (
    <p className="hist-now">
      <b className="disp">
        {last ? fmt(last.value) : '—'}
        {last && (unit === '%' ? '%' : unit && <i>{unit}</i>)}
      </b>
      {last && <span>{t.fmt.date(last.at)}</span>}
      {trend !== null && <em className={trend > 0 ? 'up' : trend < 0 ? 'down' : ''}>{weekly(t, trend, unit, fmt, period)}</em>}
    </p>
  );
}
