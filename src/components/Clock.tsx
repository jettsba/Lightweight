import { useEffect, useState } from 'react';
import { fmtClock } from '../../shared/format';
import { useT } from '../lib/i18n';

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

/** The workout clock, in one shape everywhere it appears. */
export function Clock({ seconds, className }: { seconds: number; className?: string }) {
  const text = fmtClock(seconds);
  const t = useT();
  return (
    <span className={className ? `dur ${className}` : 'dur'} aria-label={t.header.workoutTime(text)}>
      {text}
    </span>
  );
}
