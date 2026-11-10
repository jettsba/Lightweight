import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../lib/i18n';

export interface Point {
  /** ISO timestamp. */
  at: string;
  value: number;
}

/** Round steps for the value axis: 68.5 / 69 / 69.5, never 68.37 / 68.91. */
function niceTicks(lo: number, hi: number, want: number): number[] {
  const span = Math.max(hi - lo, 0.5);
  const raw = span / want;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const from = Math.floor(lo / step) * step;
  const to = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = from; v <= to + step / 1e6; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

const PAD = { l: 44, r: 14, t: 12, b: 26 };

/** A made-up line for a chart that has nothing to draw yet: the shape of a chart, no numbers. */
const STUB = [0.62, 0.5, 0.56, 0.4, 0.46, 0.34, 0.42, 0.3];

/** A plain SVG line for body numbers. Deliberately not recharts: this ships on the screens
 *  the gym opens, and the chart library stays behind the logs page. It sizes itself to its box
 *  and reads out the point under the pointer, like the charts in the journal. */
export function MetricChart({
  points, unit, fmt, scale = (n) => n, height = 220, empty, stub, target,
}: {
  points: Point[];
  unit: string;
  /** A stored value (kg, cm) as the display number. */
  fmt: (n: number) => string;
  /** A stored value in display units (lb, in): the axis steps are round in what the reader sees. */
  scale?: (n: number) => number;
  /** Pixels, or 'fill' to take the height the layout gives the box. */
  height?: number | 'fill';
  /** What an empty chart says instead of the generic "no readings". */
  empty?: string;
  /** Draws the placeholder under this message whatever the points, for a number that can't be
   *  worked out yet. */
  stub?: string;
  /** A dashed line for a value to reach, with its label (value included) at the right end. */
  target?: { value: number; label: string };
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [active, setActive] = useState<number | null>(null);
  // A finger reads a point only on a tap: a touch that moves is a scroll and lights nothing up.
  const touch = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    if (active === null) return;
    const away = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && !box.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [active]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = size.w;
  const H = height === 'fill' ? size.h : height;
  const boxProps = {
    ref: box,
    className: height === 'fill' ? 'mchart-box fill' : 'mchart-box',
    style: height === 'fill' ? undefined : { height },
  };

  const message =
    stub ??
    (points.length === 0 ? (empty ?? t.body.noReadings) : points.length === 1 ? t.body.oneReading : null);
  if (message !== null) {
    const sx = (i: number) => PAD.l + (i / (STUB.length - 1)) * Math.max(W - PAD.l - PAD.r, 1);
    const sy = (f: number) => PAD.t + f * (H - PAD.t - PAD.b);
    const stubDates = Math.max(2, Math.min(6, Math.floor((W - PAD.l - PAD.r) / 84) + 1));
    return (
      <div {...boxProps} className={`${boxProps.className} stub`}>
        {W > 0 && H > 0 && (
          <svg className="mchart" width={W} height={H} aria-hidden="true">
            {/* The axes keep their labels, each an X, so an empty chart reads like a full one. */}
            {[0, 1, 2, 3].map((k) => (
              <g key={k}>
                <line className="grid" x1={PAD.l} y1={sy(k / 3)} x2={W - PAD.r} y2={sy(k / 3)} />
                <text className="ax" x={PAD.l - 10} y={sy(k / 3) + 4} textAnchor="end">
                  X
                </text>
              </g>
            ))}
            {Array.from({ length: stubDates }, (_, i) => (
              <text
                key={i}
                className="ax"
                x={PAD.l + (i / (stubDates - 1)) * Math.max(W - PAD.l - PAD.r, 1)}
                y={H - 6}
                textAnchor={i === 0 ? 'start' : i === stubDates - 1 ? 'end' : 'middle'}
              >
                X
              </text>
            ))}
            <path className="line" d={STUB.map((f, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)} ${sy(f).toFixed(1)}`).join(' ')} />
          </svg>
        )}
        <p className="mchart-veil" style={{ left: PAD.l, right: PAD.r, top: PAD.t, bottom: PAD.b }}>
          {message}
        </p>
      </div>
    );
  }

  const xs = points.map((p) => Date.parse(p.at));
  const vs = points.map((p) => scale(p.value));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const lo = Math.min(...vs, ...(target ? [target.value] : []));
  const hi = Math.max(...vs, ...(target ? [target.value] : []));
  // A flat series still gets air above and below rather than a divide by zero.
  const pad = (hi - lo) * 0.15 || Math.max(hi * 0.02, 0.5);
  const ticks = niceTicks(lo - pad, hi + pad, H >= 200 ? 4 : 3);
  const bottom = ticks[0]!;
  const top = ticks[ticks.length - 1]!;
  const plotW = Math.max(W - PAD.l - PAD.r, 1);
  const plotH = H - PAD.t - PAD.b;
  const px = (ms: number) => PAD.l + (x1 === x0 ? plotW / 2 : ((ms - x0) / (x1 - x0)) * plotW);
  const py = (v: number) => PAD.t + ((top - v) / (top - bottom)) * plotH;

  const line = points.map((_, i) => `${i === 0 ? 'M' : 'L'}${px(xs[i]!).toFixed(1)} ${py(vs[i]!).toFixed(1)}`).join(' ');
  const area = `${line} L${px(x1).toFixed(1)} ${PAD.t + plotH} L${px(x0).toFixed(1)} ${PAD.t + plotH} Z`;
  const last = points.length - 1;

  // Dates along the bottom, spread evenly in time, as many as fit without touching.
  const nDates = Math.max(2, Math.min(points.length, Math.floor(plotW / 84) + 1));
  const dates: { x: number; label: string }[] = [];
  for (let i = 0; i < nDates; i++) {
    const ms = x0 + ((x1 - x0) * i) / (nDates - 1);
    const label = t.fmt.shortDate(new Date(ms).toISOString());
    if (dates.some((d) => d.label === label)) continue;
    dates.push({ x: px(ms), label });
  }

  function pick(clientX: number) {
    const r = box.current!.getBoundingClientRect();
    const x = clientX - r.left;
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(px(xs[i]!) - x) < Math.abs(px(xs[best]!) - x)) best = i;
    setActive(best);
  }

  const a = active !== null ? points[active] : undefined;
  const ax = a ? px(xs[active!]!) : 0;
  const ay = a ? py(vs[active!]!) : 0;

  return (
    <div
      {...boxProps}
      tabIndex={0}
      role="img"
      aria-label={t.body.chartAria(points.length, fmt(Math.min(...points.map((p) => p.value))), fmt(Math.max(...points.map((p) => p.value))), unit)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') pick(e.clientX);
        else touch.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') return pick(e.clientX);
        const t = touch.current;
        if (t && !t.moved && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) {
          t.moved = true;
          setActive(null);
        }
      }}
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse' && touch.current && !touch.current.moved) pick(e.clientX);
        touch.current = null;
      }}
      onPointerCancel={() => {
        touch.current = null;
        setActive(null);
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const step = e.key === 'ArrowLeft' ? -1 : 1;
        setActive((i) => Math.min(last, Math.max(0, i === null ? last : i + step)));
      }}
    >
      {W > 0 && H > 0 && (
        <svg className="mchart" width={W} height={H} aria-hidden="true">
          {ticks.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.l} y1={py(v)} x2={W - PAD.r} y2={py(v)} />
              <text className="ax" x={PAD.l - 10} y={py(v) + 4} textAnchor="end">
                {String(Math.round(v * 100) / 100)}
              </text>
            </g>
          ))}
          {dates.map((d, i) => (
            <text
              key={d.label}
              className="ax"
              x={d.x}
              y={H - 6}
              textAnchor={i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}
            >
              {d.label}
            </text>
          ))}
          {target && (
            <g className="target">
              <line x1={PAD.l} y1={py(target.value)} x2={W - PAD.r} y2={py(target.value)} />
              <text x={W - PAD.r} y={py(target.value) - 6} textAnchor="end">
                {target.label}
              </text>
            </g>
          )}
          <path className="fill" d={area} />
          <path className="line" d={line} />
          {a && <line className="cursor" x1={ax} y1={PAD.t} x2={ax} y2={PAD.t + plotH} />}
          {points.map((_, i) => (
            <circle key={i} className={i === last ? 'dot last' : 'dot'} cx={px(xs[i]!)} cy={py(vs[i]!)} r={i === last ? 4.5 : 3.5} />
          ))}
          {a && <circle className="dot on" cx={ax} cy={ay} r="6" />}
        </svg>
      )}
      {a && (
        <div
          className="chart-tip mchart-tip"
          style={{
            left: Math.min(Math.max(ax, 70), W - 70),
            top: ay,
            transform: ay < 70 ? 'translate(-50%, 16px)' : 'translate(-50%, calc(-100% - 16px))',
          }}
        >
          <span>{t.fmt.date(a.at)}</span>
          <b>
            {fmt(a.value)}{unit ? ` ${unit}` : ''}
          </b>
        </div>
      )}
    </div>
  );
}

/** Change over the last `days`: the newest reading against the line between the two readings
 *  either side of `days` before it, so a gap in logging does not stretch "a week" into three.
 *  Null until the readings cover the whole span. */
export function trendOver(points: Point[], days: number, round = 10): number | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1]!;
  const cutoff = Date.parse(last.at) - days * 86_400_000;
  let i = -1;
  for (let k = 0; k < points.length; k++) if (Date.parse(points[k]!.at) <= cutoff) i = k;
  if (i < 0) return null;
  const a = points[i]!;
  const b = points[i + 1]!;
  const ta = Date.parse(a.at);
  const tb = Date.parse(b.at);
  const base = tb === ta ? a.value : a.value + ((b.value - a.value) * (cutoff - ta)) / (tb - ta);
  return Math.round((last.value - base) * round) / round;
}
