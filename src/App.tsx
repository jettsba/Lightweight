import clsx from 'clsx';
import { lazy, Suspense, useEffect } from 'react';
import { Toaster } from 'sonner';
import { Header } from './components/Header';
import { Pill } from './components/Pill';
import { Stage } from './components/Stage';
import { match, navigate, usePath } from './lib/router';
import { useT } from './lib/i18n';
import { useApp } from './lib/store';
import { BodyHistoryScreen, BodyScreen } from './screens/Body';
import { Done } from './screens/Done';
import { Home } from './screens/Home';
import { SignIn } from './screens/SignIn';
import { PlanEditor } from './screens/PlanEditor';
import { SharedPlanScreen } from './screens/SharedPlan';
import { PlansScreen } from './screens/Plans';
import { AccountScreen, ProfileScreen } from './screens/Profile';
import { WorkoutScreen } from './screens/Workout';

/** Clear of the status bar and the notch; level with the content column on the sides. */
const TOAST_INSET = {
  top: 'calc(var(--safe-top) + 66px)',
  left: 'var(--gutter)',
  right: 'var(--gutter)',
  bottom: 'calc(var(--safe-bottom) + 16px)',
};

// Charts only live on the logs screen: keep recharts out of the bundle the gym opens.
// After a deploy, an open app may ask for a chunk hash that no longer exists: reload once to pick up the new build.
const Logs = lazy(() =>
  import('./screens/Logs')
    .then((m) => {
      sessionStorage.removeItem('lw.chunk-reload');
      return { default: m.Logs };
    })
    .catch((err: unknown) => {
      if (!sessionStorage.getItem('lw.chunk-reload')) {
        sessionStorage.setItem('lw.chunk-reload', '1');
        location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }),
);

function Screen({ path }: { path: string }) {
  const boot = useApp((s) => s.boot);
  const error = useApp((s) => s.bootError);
  const load = useApp((s) => s.load);
  const t = useT();

  const shared = match('/p/:code', path);
  if (error?.status === 401) return shared ? <SharedPlanScreen code={shared.code!} signedIn={false} /> : <SignIn />;
  if (!boot) {
    return (
      <>
        <Header center={<span />} />
        <main className="screen">
          {error ? (
            <div className="center-note">
              <h2 className="disp">{t.app.cantReach}</h2>
              <p>{error.message}</p>
              <button type="button" className="btn-line bone" onClick={() => load()}>
                {t.common.tryAgain}
              </button>
            </div>
          ) : (
            <div aria-busy="true" style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
              <div className="sk" style={{ height: 246 }} />
              <div className="sk" style={{ height: 54, width: '70%' }} />
              <div className="sk" style={{ height: 110 }} />
            </div>
          )}
        </main>
      </>
    );
  }

  let p: Record<string, string> | null;
  if (path === '/') return <Home />;
  if ((p = match('/workout/:id', path))) return <WorkoutScreen key={p.id} id={p.id!} />;
  if ((p = match('/done/:id', path))) return <Done key={p.id} id={p.id!} />;
  if (path === '/plans' || path === '/plans/') return <PlansScreen />;
  if (shared) return <SharedPlanScreen key={shared.code} code={shared.code!} signedIn />;
  if (path === '/plans/new') return <PlanEditor key="new" id={null} />;
  if ((p = match('/plans/:id/edit', path))) return <PlanEditor key={p.id} id={p.id!} />;
  if (path === '/profile' || path === '/profile/') return <ProfileScreen tab="profile" />;
  if (path === '/profile/body' || path === '/profile/body/') return <BodyScreen />;
  if (path === '/profile/body/history') return <BodyHistoryScreen />;
  if (path === '/profile/settings') return <ProfileScreen tab="settings" />;
  if (path === '/profile/account') return <AccountScreen />;
  if (path === '/profile/data' || path === '/logs') {
    return (
      <Suspense
        fallback={
          <main className="screen" aria-busy="true">
            <div className="sk" style={{ height: 300, marginTop: 70 }} />
          </main>
        }
      >
        <Logs />
      </Suspense>
    );
  }
  return (
    <>
      <Header />
      <main className="screen">
        <div className="center-note">
          <h2 className="disp">{t.app.nothingHere}</h2>
          <p>{t.app.noPage}</p>
        </div>
      </main>
    </>
  );
}

export function App() {
  const path = usePath();
  const load = useApp((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (path === '/logs') navigate('/profile/data', { replace: true });
  }, [path]);

  // Two screens are laid out to the screen rather than scrolled: the workout, and body data,
  // which is a figure that should shrink to fit rather than run off the bottom.
  const fixed = path.startsWith('/workout/') || path === '/profile/body';
  return (
    <div className={clsx('app', (path === '/profile/data' || path === '/logs') && 'wide', fixed && 'fixed-height')}>
      {/* On a laptop: the stage on the left, the app as a column on the right. On a phone the
          column is `display: contents` and the stage is not shown, so nothing changes there. */}
      <Stage />
      <div className="col">
        <Screen path={path} />
      </div>
      {/* Lets a tap raise the keyboard before the field that needs it exists (components/ValueSheet).
          Editable, or iOS raises nothing; parked at the top, or iOS pans the page to show it. */}
      <input id="kb-prime" className="kb-prime" inputMode="decimal" autoComplete="off" tabIndex={-1} aria-hidden="true" />
      {/* Clear of the status bar and the notch: the exact inset comes from the device.
          The width matches the content column so a toast reads as part of the app. */}
      <Pill />
      <Toaster
        position="top-center"
        // Per side, or the top inset is applied left and right too and squeezes the toast.
        offset={TOAST_INSET}
        mobileOffset={TOAST_INSET}
        style={{ ['--width' as string]: 'min(calc(100vw - 2 * var(--gutter)), var(--col))' }}
        toastOptions={{ className: 'toast', duration: 3500 }}
      />
    </div>
  );
}
