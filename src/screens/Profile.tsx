import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fmtClock, fmtFullDate, fmtKg, parseNumber } from '../../shared/format';
import { totalsOf } from '../../shared/stats';
import type { History, Profile } from '../../shared/types';
import { Header } from '../components/Header';
import { Tabs } from '../components/Tabs';
import { api, ApiError } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../lib/store';

export function ProfileScreen({ tab }: { tab: 'profile' | 'settings' }) {
  return (
    <>
      <Header />
      <main className="screen">
        <Tabs tab={tab} />
        {tab === 'profile' ? <ProfileTab /> : <SettingsTab />}
      </main>
    </>
  );
}

/** One row of the profile: shown as text until you unlock it, then the same row is a field.
 *  The button carries the state, so there is never a save you forgot to press. */
function EditRow({
  label, value, unit, placeholder, maxLength, numeric, onSave,
}: {
  label: string;
  value: string;
  unit?: string;
  placeholder: string;
  maxLength: number;
  numeric?: boolean;
  onSave: (text: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setText(value);
  }, [value, editing]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    if (text.trim() === value.trim()) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await onSave(text.trim());
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : `Could not save the ${label.toLowerCase()}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="erow" onSubmit={submit}>
      <span className="erow-l">{label}</span>
      {editing ? (
        <input
          ref={ref}
          className="erow-in"
          autoFocus
          value={text}
          maxLength={maxLength}
          placeholder={placeholder}
          inputMode={numeric ? 'decimal' : 'text'}
          enterKeyHint="done"
          autoComplete="off"
          aria-label={label}
          onChange={(e) => setText(numeric ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value)}
        />
      ) : (
        <span className={value ? 'erow-v disp' : 'erow-v disp empty'}>
          {value || placeholder}
          {value && unit ? <i>{unit}</i> : null}
        </span>
      )}
      {/* Never a submit button. Switching the type mid-click meant React had already made it
          one by the time the browser ran the click's default action, so the row opened and
          submitted itself in the same tap and looked like a button that does nothing. */}
      <button type="button" className="erow-b" disabled={busy} onClick={() => (editing ? void submit() : setEditing(true))}>
        {busy ? '…' : editing ? 'Save' : 'Edit'}
      </button>
    </form>
  );
}

function ProfileTab() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  const [hist, setHist] = useState<History | null>(null);

  // The totals are the reward for finishing sessions, so they live here rather than buried
  // in the logs page. One extra request, on a screen nobody opens mid-set.
  useEffect(() => {
    let alive = true;
    api
      .history()
      .then((h) => alive && setHist(h))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const save = async (p: Partial<Profile>) => {
    const next = await api.saveProfile(p);
    patch((b) => ({ ...b, profile: next }));
  };

  const t = hist ? totalsOf(hist) : null;
  const p = boot.profile;

  return (
    <section>
      <div className="head-row">
        <h1 className="section-h disp">You</h1>
        <button type="button" className="btn-line" onClick={() => navigate('/profile/account')}>
          Manage account
        </button>
      </div>
      <div className="erows">
        <EditRow
          label="Name"
          value={p.name ?? ''}
          placeholder="Not set"
          maxLength={40}
          onSave={(text) => save({ name: text })}
        />
        <EditRow
          label="Age"
          value={p.age === null ? '' : String(p.age)}
          placeholder="—"
          maxLength={3}
          numeric
          onSave={(text) => save({ age: text === '' ? null : parseNumber(text) })}
        />
        <EditRow
          label="Height"
          value={p.height === null ? '' : fmtKg(p.height)}
          unit="cm"
          placeholder="—"
          maxLength={5}
          numeric
          onSave={(text) => save({ height: text === '' ? null : parseNumber(text) })}
        />
        <div className="erow static">
          <span className="erow-l">Started</span>
          <span className="erow-v disp">{fmtFullDate(`${boot.plan.startDate}T12:00:00`)}</span>
        </div>
      </div>

      <div className="kpis">
        <div>
          <b className="disp">{t ? t.workouts : boot.doneCount}</b>
          <span>Workouts</span>
        </div>
        <div>
          <b className="disp">{t ? t.sets : '—'}</b>
          <span>Sets logged</span>
        </div>
        <div>
          <b className="disp">{t ? fmtClock(t.trained) : '—'}</b>
          <span>Time trained</span>
        </div>
        <div>
          <b className="disp">{t ? Math.round(t.volume / 1000) : '—'}</b>
          <span>Tonnes moved</span>
        </div>
      </div>
    </section>
  );
}

function SettingsTab() {
  const [me, setMe] = useState<{ email: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    let alive = true;
    api.auth
      .me()
      .then((r) => alive && setMe(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // An armed button that stays armed is a trap for the next person who opens this screen.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  async function signOut() {
    setBusy(true);
    try {
      await api.auth.signOut();
      location.href = '/';
    } catch {
      toast.error('Could not sign out');
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="section-h disp">Settings</h1>
      <ul className="list-rows">
        <li>
          <span>Signed in as</span>
          <span>{me?.email ?? '…'}</span>
        </li>
        <li>
          <span>Units</span>
          <span>Kilograms · centimetres</span>
        </li>
        <li>
          <span>Theme</span>
          <span>Dark</span>
        </li>
        <li>
          <span>Version</span>
          <span className="num">{__APP_VERSION__}</span>
        </li>
      </ul>
      <button
        type="button"
        className={armed ? 'btn-line danger' : 'btn-line'}
        style={{ width: '100%', marginTop: 20 }}
        disabled={busy}
        onClick={() => (armed ? void signOut() : setArmed(true))}
      >
        {busy ? 'Signing out…' : armed ? 'Tap again to sign out' : 'Sign out'}
      </button>
    </section>
  );
}

/** Everything about the account itself, away from the day-to-day settings: the address it is
 *  tied to, the other devices it is open on, and the way out. */
export function AccountScreen() {
  const [me, setMe] = useState<{ email: string | null; createdAt: string | null; sessions: number } | null>(null);
  const [confirm, setConfirm] = useState('');
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = () => api.auth.me().then(setMe).catch(() => {});
  useEffect(() => {
    void reload();
  }, []);

  async function act(what: 'others' | 'delete') {
    setBusy(true);
    try {
      if (what === 'others') {
        await api.auth.signOutOthers();
        toast('Signed out everywhere else');
        await reload();
      } else {
        await api.auth.deleteAccount(confirm.trim());
        location.href = '/';
        return;
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="screen">
        <button type="button" className="link back" onClick={() => navigate('/profile')}>
          ← Profile
        </button>
        <h1 className="section-h disp">Account</h1>
        <ul className="list-rows">
          <li>
            <span>Email</span>
            <span>{me?.email ?? '…'}</span>
          </li>
          <li>
            <span>Sign-in</span>
            <span>Code by email</span>
          </li>
          <li>
            <span>Member since</span>
            <span>{me?.createdAt ? fmtFullDate(me.createdAt) : '…'}</span>
          </li>
          <li>
            <span>Signed in on</span>
            <span className="num">{me ? `${me.sessions} device${me.sessions === 1 ? '' : 's'}` : '…'}</span>
          </li>
        </ul>

        <button
          type="button"
          className="btn-line"
          style={{ width: '100%', marginTop: 18 }}
          disabled={busy || (me?.sessions ?? 0) < 2}
          onClick={() => void act('others')}
        >
          Sign out everywhere else
        </button>
        <p className="hint-text" style={{ marginTop: 10 }}>
          Ends every session but this one. Use it if you signed in on a device you no longer have.
        </p>

        <h2 className="section-h disp" style={{ fontSize: 30, marginTop: 34 }}>
          Delete account
        </h2>
        <p className="hint-text">
          Every workout, every measurement, gone for good. Export your log from the Data tab first if you want to keep it.
        </p>
        {arm ? (
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              void act('delete');
            }}
          >
            <label htmlFor="confirm">Type {me?.email ?? 'your email'} to confirm</label>
            <input id="confirm" autoComplete="off" autoCapitalize="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button type="submit" className="btn-line danger" disabled={busy || !confirm.trim()}>
              {busy ? 'Deleting…' : 'Delete it all'}
            </button>
          </form>
        ) : (
          <button type="button" className="btn-line danger" style={{ width: '100%' }} onClick={() => setArm(true)}>
            Delete account
          </button>
        )}
      </main>
    </>
  );
}
