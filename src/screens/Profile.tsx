import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fmtClock, fmtDate, fmtKg, parseNumber } from '../../shared/format';
import { totalsOf } from '../../shared/stats';
import type { History, Profile } from '../../shared/types';
import { Header } from '../components/Header';
import { Tabs } from '../components/Tabs';
import { api, ApiError, getToken, setToken } from '../lib/api';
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
      <button
        type={editing ? 'submit' : 'button'}
        className="erow-b"
        disabled={busy}
        onClick={() => {
          if (!editing) setEditing(true);
        }}
      >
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
      <h1 className="section-h disp">You</h1>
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
          <span className="erow-v disp">{fmtDate(`${boot.plan.startDate}T12:00:00`)}</span>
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
  const [key, setKey] = useState(getToken() ?? '');
  const load = useApp((s) => s.load);
  return (
    <section>
      <h1 className="section-h disp">Settings</h1>
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          setToken(key.trim() || null);
          toast(key.trim() ? 'Access key saved on this device' : 'Access key removed');
          void load();
        }}
      >
        <label htmlFor="key">Access key</label>
        <input id="key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        <button type="submit" className="btn-line">
          Save key
        </button>
      </form>
      <p className="hint-text">Only needed when the server has an access key set. It stays on this device.</p>
      <ul className="list-rows">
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
    </section>
  );
}
