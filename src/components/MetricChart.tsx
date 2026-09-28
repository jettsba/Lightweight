import { fmtKg, fmtShortDate } from '../../shared/format';

export interface Point {
  /** ISO timestamp. */
  at: string;
  value: number;
}

/** A plain SVG line for body numbers. Deliberately not recharts: this ships on the screens
 *  the gym opens, and the chart library stays behind the logs page. */
export function MetricChart({ points, unit, height = 150 }: { points: Point[]; unit: string; height?: number }) {
  if (points.length < 2) {
    return (
      <div className="chart-empty" style={{ minHeight: height }}>
        <p>{points.length === 1 ? `One reading so far: ${fmtKg(points[0]!.value)} ${unit}. Log another and this draws a line.` : 'No readings yet.'}</p>
      </div>
    );
  }

  const W = 320;
  const H = 120;
  const padR = 34;
  const padB = 16;
  const xs = points.map((p) => Date.parse(p.at));
  const vs = points.map((p) => p.value);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  // A flat series still deserves a line through the middle rather than a divide by zero.
  const pad = (hi - lo) * 0.25 || Math.max(hi * 0.02, 0.5);
  const top = hi + pad;
  const bottom = lo - pad;
  const px = (t: number) => (x1 === x0 ? 0 : ((t - x0) / (x1 - x0)) * (W - padR));
  const py = (v: number) => ((top - v) / (top - bottom)) * (H - padB);

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(Date.parse(p.at)).toFixed(1)} ${py(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${px(x1).toFixed(1)} ${H - padB} L${px(x0).toFixed(1)} ${H - padB} Z`;
  const lastVal = points[points.length - 1]!;

  return (
    <svg className="mchart" viewBox={`0 0 ${W} ${H}`} style={{ height }} role="img" aria-label={`${points.length} readings, from ${fmtKg(lo)} to ${fmtKg(hi)} ${unit}`}>
      <line className="grid" x1="0" y1={py(hi)} x2={W - padR} y2={py(hi)} />
      <line className="grid" x1="0" y1={py(lo)} x2={W - padR} y2={py(lo)} />
      <path className="fill" d={area} />
      <path className="line" d={line} />
      {points.map((p) => (
        <circle key={p.at} className="dot" cx={px(Date.parse(p.at))} cy={py(p.value)} r="2.4" />
      ))}
      <circle className="dot last" cx={px(Date.parse(lastVal.at))} cy={py(lastVal.value)} r="3.6" />
      <text className="ax" x={W - padR + 6} y={py(hi) + 4}>
        {fmtKg(hi)}
      </text>
      <text className="ax" x={W - padR + 6} y={py(lo) + 4}>
        {fmtKg(lo)}
      </text>
      <text className="ax" x="0" y={H - 2}>
        {fmtShortDate(points[0]!.at)}
      </text>
      <text className="ax end" x={W - padR} y={H - 2}>
        {fmtShortDate(lastVal.at)}
      </text>
    </svg>
  );
}

/** Change against the most recent reading at least `days` old. The reading it compares with
 *  comes back too: "+1.5 since 14 Sep" is a fact, "+1.5 a week" would be a guess. */
export function trendOver(points: Point[], days: number): { delta: number; since: string } | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1]!;
  const cutoff = Date.parse(last.at) - days * 86_400_000;
  let base: Point | null = null;
  for (const p of points) if (Date.parse(p.at) <= cutoff) base = p;
  if (!base) return null;
  return { delta: Math.round((last.value - base.value) * 10) / 10, since: base.at };
}
