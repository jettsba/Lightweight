import type { ReactNode } from 'react';
import { Clock, useElapsed } from './Clock';
import { navigate, usePath } from '../lib/router';
import { useApp } from '../lib/store';
import { useUi } from '../lib/ui';
import { Icon } from './Icon';

/** Plans · centre slot · profile. The centre is the week on home, STOP in a workout, START elsewhere. */
export function Header({ center }: { center?: ReactNode }) {
  const path = usePath();
  const plansOpen = useUi((s) => s.plansOpen);
  const setPlansOpen = useUi((s) => s.setPlansOpen);
  const inProfile = path.startsWith('/profile') || path.startsWith('/logs');
  const active = useApp((s) => s.boot?.active ?? null);
  // The running workout's clock ticks wherever you are in the app, not only on its own screen.
  const running = useElapsed(active?.startedAt);
  return (
    <header className="hd">
      <div className="hd-in">
        <button
          type="button"
          className={plansOpen ? 'ic on' : 'ic'}
          aria-label={plansOpen ? 'Close plans' : 'Plans'}
          aria-expanded={plansOpen}
          onClick={() => setPlansOpen(!plansOpen)}
        >
          <Icon name={plansOpen ? 'close' : 'plans'} />
        </button>
        {center ??
          (active ? (
            // A workout is running: the centre slot resumes it, never offers a fresh start.
            <button type="button" className="hd-btn resume disp" onClick={() => navigate(`/workout/${active.id}`)}>
              <span>RESUME</span>
              <Clock seconds={running} className="small" />
            </button>
          ) : (
            <button type="button" className="hd-btn disp" onClick={() => navigate('/')}>
              START
            </button>
          ))}
        <button
          type="button"
          className={inProfile ? 'ic on' : 'ic'}
          aria-label="Profile"
          aria-current={inProfile ? 'page' : undefined}
          onClick={() => {
            setPlansOpen(false);
            navigate('/profile');
          }}
        >
          <Icon name="profile" />
        </button>
      </div>
    </header>
  );
}
