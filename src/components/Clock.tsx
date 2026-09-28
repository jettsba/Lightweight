import { useEffect, useState } from 'react';
import { fmtDuration } from '../../shared/format';

/** Seconds since `startedAt`, re-rendered every second so a running clock is never stale. */
export function useElapsed(startedAt: string | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  return startedAt ? (now - Date.parse(startedAt)) / 1000 : 0;
}

/** A duration with the unit letters kept quiet, so the numbers read at a glance. */
export function Clock({ seconds, className }: { seconds: number; className?: string }) {
  const text = fmtDuration(seconds);
  return (
    <span className={className ? `dur ${className}` : 'dur'} aria-label={`Workout time ${text}`}>
      {text
        .split(/([a-z])/i)
        .filter(Boolean)
        .map((part, i) => (/[a-z]/i.test(part) ? <i key={i}>{part}</i> : <span key={i}>{part}</span>))}
    </span>
  );
}
