import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fmtDate, fmtDuration, fmtWeekday } from '../../shared/format';
import { daysUntilStart, isDeload, nextDay, weekOf } from '../../shared/program';
import { Header } from '../components/Header';
import { api, ApiError } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useApp } from '../lib/store';
import lever from '../assets/dither/lever-worm.png';
import speck from '../assets/dither/speck.png';

const REG = (
  <svg viewBox="0 0 18 18" aria-hidden="true">
    <circle cx="9" cy="9" r="5" />
    <path d="M9 0v18M0 9h18" />
  </svg>
);

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function Home() {
  const boot = useApp((s) => s.boot)!;
  const load = useApp((s) => s.load);
  const plan = boot.plan;
  const today = new Date();
  const week = weekOf(plan.startDate, today, plan.weeks);
  const deload = isDeload(plan, week);
  const suggested = nextDay(plan.days, boot.lastDone?.dayCode ?? null, today);
  const [day, setDay] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  const active = boot.active;

  useEffect(() => setDay(suggested), [suggested]);

  async function start() {
    if (active) {
      navigate(`/workout/${active.id}`);
      return;
    }
    setBusy(true);
    try {
      const d = await api.startWorkout(day, week);
      await load();
      navigate(`/workout/${d.workout.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'active_exists' && typeof e.data?.workoutId === 'string') {
        await load();
        navigate(`/workout/${e.data.workoutId}`);
      } else toast.error(e instanceof ApiError ? e.message : 'Could not start the workout');
    } finally {
      setBusy(false);
    }
  }

  const until = daysUntilStart(plan.startDate, today);
  let upnext: string;
  if (active) upnext = `In progress: day ${active.dayCode} · started ${new Date(active.startedAt).toTimeString().slice(0, 5)}`;
  else if (boot.lastDone) upnext = `Up next: ${suggested} · last logged: ${boot.lastDone.dayCode}, ${fmtWeekday(boot.lastDone.finishedAt)}`;
  else if (until > 0) upnext = `Program starts ${fmtDate(`${plan.startDate}T12:00:00`)} · up next: ${suggested}`;
  else upnext = `Up next: ${suggested} · first session`;

  const name = boot.profile.name;
  const m = { ['--m' as string]: `url(${lever})` };

  return (
    <>
      <Header
        center={
          <span className="hd-state disp" aria-label={`Week ${week} of ${plan.weeks}`}>
            Week {week}
            <small>/ {plan.weeks}</small>
          </span>
        }
      />
      <main className="screen">
        <div className="home">
          <div className="hero" aria-hidden="true">
            <div className="frame main">
              <div className="mask" style={m} />
              <div className="speck tile" style={{ ['--m' as string]: `url(${speck})` }} />
            </div>
            <div className="frame crop c1">
              <div className="mask" style={m} />
            </div>
            <div className="frame crop c2">
              <div className="mask" style={m} />
            </div>
            <span className="reg r1">{REG}</span>
            <span className="reg r2">{REG}</span>
          </div>

          <h1 className="greet disp">{name ? `Yeah buddy, ${name}.` : 'Yeah buddy.'}</h1>
          <p className="sub">
            {plan.name}
            {deload ? ' · deload week' : ''}
          </p>

          <div className="days" role="radiogroup" aria-label="Workout day">
            {plan.days.map((d) => (
              <button
                key={d.code}
                type="button"
                className="day"
                role="radio"
                aria-checked={(active ? active.dayCode : day) === d.code}
                disabled={!!active && active.dayCode !== d.code}
                onClick={() => setDay(d.code)}
              >
                <b className="disp">{d.code}</b>
                <span>{d.title}</span>
              </button>
            ))}
          </div>
          <p className="upnext">{upnext}</p>

          <div className="spacer" />
          <div className="home-actions">
            <button type="button" className="btn-go disp" onClick={start} disabled={busy}>
              {busy ? 'Starting…' : active ? 'Resume workout' : 'Start workout'}
              {active && <small>{fmtDuration((now - Date.parse(active.startedAt)) / 1000)}</small>}
            </button>
            <Link to="/profile/data" className="link">
              Update body data
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
