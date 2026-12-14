import { Fragment, useEffect, useState } from 'react';
import { fmtClock } from '../../shared/format';
import { useT } from '../lib/i18n';
import { fmtHMS } from '../lib/rest';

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
export function Clock({ seconds, className, stopwatch }: { seconds: number; className?: string; stopwatch?: boolean }) {
  const t = useT();
  // `stopwatch`: a running workout's own clock (the workout screen, Resume) stays 07:45 / 01:30:00.
  const text = stopwatch ? fmtClock(seconds) : fmtHMS(seconds, t.unit.hms);
  return (
    <span className={className ? `dur ${className}` : 'dur'} aria-label={t.header.workoutTime(text)}>
      {stopwatch ? text : <UnitTime text={text} />}
    </span>
  );
}

/** Any length of time in seconds, in the app's one format, unit letters set apart. */
export function Dur({ seconds, coarse }: { seconds: number; /** Drop the seconds once there are hours. */ coarse?: boolean }) {
  const t = useT();
  const text = fmtHMS(seconds, t.unit.hms);
  return <UnitTime text={coarse && seconds >= 3600 ? text.replace(/\s+\S+$/, '') : text} />;
}

/** A length written with unit letters ("25m 45s", "3м 0с"), the letters a step smaller so the
 *  number and its unit read apart. Fragments only: it sits inside lines that style their spans. */
export function UnitTime({ text }: { text: string }) {
  return (
    <>
      {[...text.matchAll(/(\d+)(\D+?)(\s|$)/g)].map(([, n, u, sp], i) => (
        <Fragment key={i}>
          {n}
          <small className="tu">{u}</small>
          {sp}
        </Fragment>
      ))}
    </>
  );
}

/** A target span of time, as the plan writes it: 1m 30s – 1m 50s, or one length when both ends meet. */
export function TimeRange({ lo, hi }: { lo: number; hi: number }) {
  return lo === hi ? (
    <Dur seconds={hi} />
  ) : (
    <>
      <Dur seconds={lo} /> – <Dur seconds={hi} />
    </>
  );
}

/** A target span in plain seconds, as a workout shows it: 90–120s. */
export function SecRange({ lo, hi }: { lo: number; hi: number }) {
  const t = useT();
  return (
    <>
      {lo === hi ? hi : `${lo}–${hi}`}
      <small className="tu">{t.unit.s}</small>
    </>
  );
}

/** Typed mm:ss digits as a time field draws them: "130" → 1m30s, "45" → 45s; nothing typed
 *  shows the empty clock. Unit letters smaller, the time written solid. */
export function TimeDigits({ digits }: { digits: string }) {
  const t = useT();
  const u = t.unit.hms;
  const d = digits || '000';
  const mm = d.slice(0, -2);
  const ss = d.slice(-2);
  return (
    <span className="td">
      {mm ? (
        <>
          {Number(mm)}
          <small className="tu">{u.m}</small>
          {ss.padStart(2, '0')}
        </>
      ) : (
        Number(ss)
      )}
      <small className="tu">{u.s}</small>
    </span>
  );
}
