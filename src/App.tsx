import clsx from 'clsx';
import { type FormEvent, lazy, Suspense, useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { Header } from './components/Header';
import { PlansOverlay } from './components/PlansOverlay';
import { setToken } from './lib/api';
import { match, usePath } from './lib/router';
import { useApp } from './lib/store';
import { Done } from './screens/Done';
import { Home } from './screens/Home';
import { ProfileScreen } from './screens/Profile';
import { WorkoutScreen } from './screens/Workout';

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
  if (path === '/profile' || path === '/profile/') return <ProfileScreen tab="profile" />;
  if (path === '/profile/data') return <ProfileScreen tab="data" />;
  if (path === '/profile/settings') return <ProfileScreen tab="settings" />;
  if (path === '/logs') {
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

  // Two screens are laid out to the screen rather than scrolled: the workout, and body data,
  // which is a figure that should shrink to fit rather than run off the bottom.
  const fixed = path.startsWith('/workout/') || path === '/profile/data';
  return (
    <div className={clsx('app', path === '/logs' && 'wide', fixed && 'fixed-height')}>
      <Screen path={path} />
      <PlansOverlay />
      {/* Clear of the status bar and the notch: the exact inset comes from the device. */}
      <Toaster
        position="top-center"
        offset="calc(var(--safe-top) + 66px)"
        mobileOffset="calc(var(--safe-top) + 66px)"
        toastOptions={{ className: 'toast', duration: 3500 }}
      />
    </div>
  );
}
