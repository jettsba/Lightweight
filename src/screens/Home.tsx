import { Fragment, useEffect, useState } from 'react';
import { toast } from '../components/Pill';
import { fmtClock } from '../../shared/format';
import { localDate, nextDay, weekOf } from '../../shared/program';
import type { Plan } from '../../shared/types';
import { Header } from '../components/Header';
import { CodeDialog } from '../components/ShareDialogs';
import { api, ApiError } from '../lib/api';
import { drawFrom, errText, useDraw, useT } from '../lib/i18n';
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

function Hero() {
  const m = { ['--m' as string]: `url(${lever})` };
  return (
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
  );
}

/** No plan yet: where a new account lands, instead of an error. The picture keeps one height;
 *  the words sit on the button, and whatever the phone has spare opens up between the two. */
function Welcome() {
  const t = useT();
  const [entering, setEntering] = useState(false);
  return (
    <>
      <Header />
      <main className="screen home-screen wel">
        <div className="home">
          <Hero />
          <div className="spacer" />
          <div className="wel-text">
            <h1 className="greet disp">{t.home.welcome}</h1>
            <p className="sub">{t.home.welcomeText}</p>
          </div>
          <div className="home-actions">
            <button type="button" className="btn-go disp" onClick={() => navigate('/plans/new')}>
              {t.home.createPlan}
            </button>
            <button type="button" className="link" onClick={() => setEntering(true)}>
              {t.home.enterCode}
            </button>
          </div>
        </div>
      </main>
      {entering && <CodeDialog onClose={() => setEntering(false)} />}
    </>
  );
}

export function Home() {
  const plan = useApp((s) => s.boot!.plan);
  return plan ? <PlanHome plan={plan} /> : <Welcome />;
}

function PlanHome({ plan }: { plan: Plan }) {
  const boot = useApp((s) => s.boot)!;
  const load = useApp((s) => s.load);
  const today = new Date();
  // Weeks count from the plan's first workout; until it happens this is week 1. A statistic only.
  const week = boot.lastDone || boot.active ? weekOf(plan.startDate, today) : 1;
  const complete = plan.weeks > 0 && week > plan.weeks;
  const suggested = nextDay(plan.days, boot.lastDone?.dayCode ?? null);
  const [day, setDay] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  const active = boot.active;
  const t = useT();
  const greetDraw = useDraw();

  useEffect(() => setDay(suggested), [suggested]);

  async function start() {
    if (active) {
      navigate(`/workout/${active.id}`);
      return;
    }
    setBusy(true);
    try {
      const d = await api.startWorkout(day, week, localDate(new Date()));
      await load();
      navigate(`/workout/${d.workout.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'active_exists' && typeof e.data?.workoutId === 'string') {
        await load();
        navigate(`/workout/${e.data.workoutId}`);
      } else toast.error(errText(t, e, t.home.couldNotStart));
    } finally {
      setBusy(false);
    }
  }

  const titleOf = (code: string) => plan.days.find((d) => d.code === code)?.title ?? '';
  // One line: what the last session was, as "Day A · Back + hinge" — the day as it was called
  // then, since a plan can change — or that nothing is logged yet.
  const upnext = active ? (
    <p className="upnext">
      {t.home.inProgress(active.dayCode, new Date(active.startedAt).toTimeString().slice(0, 5))}
    </p>
  ) : (
    <div className="upnext">
      <p>
        <span>{t.home.lastLogged}</span>{' '}
        {boot.lastDone
          ? t.home.dayLine(boot.lastDone.dayCode, boot.lastDone.dayTitle ?? titleOf(boot.lastDone.dayCode))
          : t.home.nothingYet}
      </p>
    </div>
  );

  const name = boot.profile.name;
  const weekText = plan.weeks > 0 && !complete ? t.home.weekOf(week, plan.weeks) : t.home.week(week);

  return (
    <>
      <Header
        center={
          <span className="hd-state disp" aria-label={weekText}>
            {weekText}
          </span>
        }
      />
      <main className="screen home-screen">
        <div className="home">
          <Hero />

          {/* "Yeah buddy!" is Ronnie Coleman's: a quote, so it is never translated. */}
          <h1 className={name ? 'greet disp' : 'greet disp no-name'}>
            {name ? drawFrom(t.home.greetings, greetDraw).replace('{name}', name) : 'Yeah buddy!'}
          </h1>
          <p className="sub">
            {plan.name}
            {plan.description ? ` · ${plan.description}` : ''}
            {complete ? t.home.planComplete : ''}
          </p>

          <div className="days" role="radiogroup" aria-label={t.home.dayGroup}>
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
                {/* A break allowed after each "+": "Quads+glutes" is one word to the browser and ran out of the card. */}
                <span>
                  {d.title.split('+').map((part, i) => (
                    <Fragment key={i}>
                      {i > 0 && (
                        <>
                          +<wbr />
                        </>
                      )}
                      {part}
                    </Fragment>
                  ))}
                </span>
              </button>
            ))}
          </div>
          {upnext}

          <div className="spacer" />
          <div className="home-actions">
            <button type="button" className="btn-go disp" onClick={start} disabled={busy}>
              {/* Starting keeps its English words in every language, resuming is translated: the owner's call. */}
              {busy ? t.home.starting : active ? t.home.resume : 'Start workout'}
              {/* The one place time stays a clock (07:45): a stopwatch on the button, the owner's call. */}
              {active && <small>{fmtClock((now - Date.parse(active.startedAt)) / 1000)}</small>}
            </button>
            <Link to="/profile/body" className="link">
              {t.home.updateBody}
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
