import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fmtClock, fmtDate, fmtWeekday } from '../../shared/format';
import { daysUntilStart, isDeload, nextDay, programWeek, weekOf } from '../../shared/program';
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
  // The week counts up from the first session and never stops; the plan itself rotates.
  const week = weekOf(plan.startDate, today);
  const planWeek = programWeek(week, plan.weeks);
  const deload = isDeload(plan, planWeek);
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
      const d = await api.startWorkout(day, planWeek);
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
  const titleOf = (code: string) => plan.days.find((d) => d.code === code)?.title ?? '';
  const upnext = active ? (
    <p className="upnext">
      In progress: day {active.dayCode} · started {new Date(active.startedAt).toTimeString().slice(0, 5)}
    </p>
  ) : (
    // Two lines, one fact each: what is next, and what the last one was.
    <div className="upnext">
      <p>
        <span>Up next:</span> {suggested} — {titleOf(suggested)}
      </p>
      {boot.lastDone ? (
        <p>
          <span>Last logged:</span> {boot.lastDone.dayCode} — {titleOf(boot.lastDone.dayCode)}{' '}
          <em>[{fmtWeekday(boot.lastDone.finishedAt)}]</em>
        </p>
      ) : (
        <p>
          <span>{until > 0 ? 'Starts:' : 'Last logged:'}</span>{' '}
          {until > 0 ? fmtDate(`${plan.startDate}T12:00:00`) : 'nothing yet — this is the first'}
        </p>
      )}
    </div>
  );

  const name = boot.profile.name;
  const m = { ['--m' as string]: `url(${lever})` };

  return (
    <>
      <Header
        center={
          <span className="hd-state disp" aria-label={`Week ${week}`}>
            Week {week}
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

          <h1 className={name ? 'greet disp' : 'greet disp no-name'}>{name ? `Yeah buddy, ${name}.` : 'Yeah buddy.'}</h1>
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
          {upnext}

          <div className="spacer" />
          <div className="home-actions">
            <button type="button" className="btn-go disp" onClick={start} disabled={busy}>
              {busy ? 'Starting…' : active ? 'Resume workout' : 'Start workout'}
              {active && <small>{fmtClock((now - Date.parse(active.startedAt)) / 1000)}</small>}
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
