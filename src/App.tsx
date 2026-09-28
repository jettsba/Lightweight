import clsx from 'clsx';
import { type FormEvent, lazy, Suspense, useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { Header } from './components/Header';
import { setToken } from './lib/api';
import { match, navigate, usePath } from './lib/router';
import { useApp } from './lib/store';
import { BodyScreen, MetricScreen } from './screens/Body';
import { Done } from './screens/Done';
import { Home } from './screens/Home';
import { PlansScreen } from './screens/Plans';
import { ProfileScreen } from './screens/Profile';
import { WorkoutScreen } from './screens/Workout';
import type { BodyField } from '../shared/types';

const BODY_FIELDS = ['body_weight', 'neck', 'chest', 'arm', 'waist', 'hips', 'thigh', 'calf'] as const;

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

function AccessGate() {
  const [key, setKey] = useState('');
  const [tried, setTried] = useState(false);
  const load = useApp((s) => s.load);
  const loading = useApp((s) => s.loading);
  return (
    <main className="screen">
      <form
        className="center-note"
        style={{ textAlign: 'left' }}
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setToken(key.trim() || null);
          setTried(true);
          void load();
        }}
      >
        <h2 className="disp">Access key</h2>
        <p>This server is locked. Enter the key once; it stays on this device.</p>
        <div className="field">
          <input
            type="password"
            autoFocus
            autoComplete="off"
            value={key}
            aria-label="Access key"
            aria-invalid={tried && !loading ? true : undefined}
            aria-describedby={tried && !loading ? 'key-err' : undefined}
            onChange={(e) => setKey(e.target.value)}
          />
          {tried && !loading && (
            <p id="key-err" className="field-error" style={{ margin: 0 }} role="alert">
              That key didn’t work. Check it and try again.
            </p>
          )}
        </div>
        <button type="submit" className="btn-go disp">
          Unlock
        </button>
      </form>
    </main>
  );
}

function Screen({ path }: { path: string }) {
  const boot = useApp((s) => s.boot);
  const error = useApp((s) => s.bootError);
  const load = useApp((s) => s.load);

  if (error?.status === 401) return <AccessGate />;
  if (!boot) {
    return (
      <>
        <Header center={<span />} />
        <main className="screen">
          {error ? (
            <div className="center-note">
              <h2 className="disp">Can’t reach the gym log</h2>
              <p>{error.message}</p>
              <button type="button" className="btn-line bone" onClick={() => load()}>
                Try again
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
  if (path === '/profile' || path === '/profile/') return <ProfileScreen tab="profile" />;
  if (path === '/profile/body' || path === '/profile/body/') return <BodyScreen />;
  if ((p = match('/profile/body/:field', path)) && (BODY_FIELDS as readonly string[]).includes(p.field!)) {
    return <MetricScreen key={p.field} field={p.field as BodyField} />;
  }
  if (path === '/profile/settings') return <ProfileScreen tab="settings" />;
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
          <h2 className="disp">Nothing here</h2>
          <p>This page does not exist.</p>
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
  const fixed = path.startsWith('/workout/') || path.startsWith('/profile/body');
  return (
    <div className={clsx('app', (path === '/profile/data' || path === '/logs') && 'wide', fixed && 'fixed-height')}>
      <Screen path={path} />
      {/* Parked off-screen so a tap can open the keyboard before the screen that needs it exists. */}
      <input id="kb-prime" className="kb-prime" inputMode="decimal" tabIndex={-1} aria-hidden="true" readOnly />
      {/* Clear of the status bar and the notch: the exact inset comes from the device.
          The width matches the content column so a toast reads as part of the app. */}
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
