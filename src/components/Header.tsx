import type { ReactNode } from 'react';
import { Clock, useElapsed } from './Clock';
import { navigate, usePath } from '../lib/router';
import { useT } from '../lib/i18n';
import { useApp } from '../lib/store';
import { Icon } from './Icon';

/** Plans · centre slot · profile. The centre is the week on home, STOP in a workout, START elsewhere. */
export function Header({ center }: { center?: ReactNode }) {
  const path = usePath();
  const inPlans = path.startsWith('/plans');
  const inProfile = path.startsWith('/profile');
  const active = useApp((s) => s.boot?.active ?? null);
  // The running workout's clock ticks wherever you are in the app, not only on its own screen.
  const running = useElapsed(active?.startedAt);
  const t = useT();
  return (
    <header className="hd">
      <div className="hd-in">
        <button
          type="button"
          className={inPlans ? 'ic on' : 'ic'}
          aria-label={t.header.plans}
          aria-current={inPlans ? 'page' : undefined}
          onClick={() => navigate('/plans')}
        >
          <Icon name="plans" />
        </button>
        {center ??
          (active ? (
            // A workout is running: the centre slot resumes it, never offers a fresh start.
            // START, RESUME and STOP stay in English in every language: the owner's call.
            <button type="button" className="hd-btn resume disp" onClick={() => navigate(`/workout/${active.id}`)}>
              <span>RESUME</span>
              <Clock seconds={running} className="small" stopwatch />
            </button>
          ) : (
            <button type="button" className="hd-btn disp" onClick={() => navigate('/')}>
              START
            </button>
          ))}
        <button
          type="button"
          className={inProfile ? 'ic on' : 'ic'}
          aria-label={t.header.profile}
          aria-current={inProfile ? 'page' : undefined}
          onClick={() => navigate('/profile')}
        >
          <Icon name="profile" />
        </button>
      </div>
    </header>
  );
}
