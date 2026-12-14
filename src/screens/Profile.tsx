import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from '../components/Pill';
import { parseNumber } from '../../shared/format';
import { Dur } from '../components/Clock';
import { totalsOf } from '../../shared/stats';
import type { Profile } from '../../shared/types';
import { AccentPicker } from '../components/AccentPicker';
import { Header } from '../components/Header';
import { Tabs } from '../components/Tabs';
import { api, useHistory } from '../lib/api';
import { errText, LANGS, useLang, useT } from '../lib/i18n';
import { useRestTimer } from '../lib/rest';
import { fmtLength, parseLengthCm, UNIT_SYSTEMS, useUnits } from '../lib/units';
import { navigate } from '../lib/router';
import { toggleViewportProbe } from '../lib/viewport';
import { useApp } from '../lib/store';
import { useTheme } from '../lib/themes';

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
  const t = useT();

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
      toast.error(errText(t, err, t.profile.couldNotSave(label)));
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
        {busy ? '…' : editing ? t.common.save : t.common.edit}
      </button>
    </form>
  );
}

function ProfileTab() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  // The totals are the reward for finishing sessions, so they live here rather than buried in
  // the logs page. Cached with the journal: coming back shows them at once (see cache.ts).
  const read = useHistory();
  const hist = read.data ?? null;
  const t = useT();
  const sys = useUnits((s) => s.sys);

  const save = async (p: Partial<Profile>) => {
    const next = await api.saveProfile(p);
    patch((b) => ({ ...b, profile: next }));
  };

  const tot = hist ? totalsOf(hist) : null;
  const p = boot.profile;

  return (
    <section className="profile-tab">
      <div className="pt-main">
        <div className="head-row">
          <h1 className="section-h disp">{t.profile.you}</h1>
          <button type="button" className="btn-line" onClick={() => navigate('/profile/account')}>
            {t.profile.manage}
          </button>
      </div>
      <div className="erows">
        <EditRow
          label={t.profile.name}
          value={p.name ?? ''}
          placeholder={t.profile.notSet}
          maxLength={40}
          onSave={(text) => save({ name: text })}
        />
        <EditRow
          label={t.profile.age}
          value={p.age === null ? '' : String(p.age)}
          placeholder="—"
          maxLength={3}
          numeric
          onSave={(text) => save({ age: text === '' ? null : parseNumber(text) })}
        />
        <EditRow
          label={t.profile.height}
          value={p.height === null ? '' : fmtLength(p.height, sys)}
          unit={t.fmt.lengthUnit}
          placeholder="—"
          maxLength={5}
          numeric
          onSave={(text) => save({ height: text === '' ? null : parseLengthCm(text, sys) })}
        />
        {/* Only the body-fat estimate reads it: its formula differs for men and women. */}
        <div className="erow static">
          <span className="erow-l" id="sex-l">
            {t.profile.sex}
          </span>
          <span className={p.sex ? 'erow-v disp' : 'erow-v disp empty'} aria-hidden="true">
            {p.sex ? t.profile.sexNames[p.sex] : '—'}
          </span>
          <span className="seg even" role="radiogroup" aria-labelledby="sex-l">
            {(['m', 'f'] as const).map((x) => (
              <button
                key={x}
                type="button"
                role="radio"
                aria-label={t.profile.sexNames[x]}
                aria-checked={p.sex === x}
                onClick={() =>
                  p.sex !== x && save({ sex: x }).catch((err: unknown) => toast.error(errText(t, err, t.profile.couldNotSave(t.profile.sex))))
                }
              >
                {t.profile.sexes[x]}
              </button>
            ))}
          </span>
        </div>
        {boot.plan && (
          <div className="erow static">
            <span className="erow-l">{t.profile.started}</span>
            <span className="erow-v disp">{t.fmt.fullDate(`${boot.plan.startDate}T12:00:00`)}</span>
          </div>
        )}
      </div>
      </div>

      {/* Held blank, in place, until the totals come: never a row of dashes that then fills in. */}
      <div className={hist || read.error ? 'kpis' : 'kpis wait'}>
        <div>
          <b className="disp">{tot ? tot.workouts : boot.doneCount}</b>
          <span>{t.profile.workouts}</span>
        </div>
        <div>
          <b className="disp">{tot ? tot.sets : '—'}</b>
          <span>{t.profile.sets}</span>
        </div>
        <div>
          <b className="disp">{tot ? <Dur seconds={tot.trained} coarse /> : '—'}</b>
          <span>{t.profile.time}</span>
        </div>
        <div>
          <b className="disp">{tot ? Math.round(tot.volume / 1000) : '—'}</b>
          <span>{t.profile.tonnes}</span>
        </div>
      </div>
    </section>
  );
}

const AUTHOR_URL = 'https://t.me/casheaterr';

function SettingsTab() {
  const [me, setMe] = useState<{ email: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const taps = useRef({ n: 0, at: 0 });
  const onVersionTap = () => {
    const now = Date.now();
    taps.current = now - taps.current.at < 1500 ? { n: taps.current.n + 1, at: now } : { n: 1, at: now };
    if (taps.current.n >= 5) toggleViewportProbe();
  };
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const sys = useUnits((s) => s.sys);
  const setSys = useUnits((s) => s.setSys);
  const mode = useTheme((s) => s.mode);
  const setMode = useTheme((s) => s.setMode);
  const restOn = useRestTimer((s) => s.on);
  const setRestOn = useRestTimer((s) => s.setOn);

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
      toast.error(t.settings.couldNotSignOut);
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="section-h disp">{t.settings.title}</h1>
      {/* How the app looks and behaves on the left; the account, the version and signing out on
          the right. A phone reads them in that order, one under the other. */}
      <div className="page-cols">
        <ul className="list-rows">
          <li>
            <span id="lang-l">{t.settings.language}</span>
            {/* Each name in its own language, so it can be found by someone who reads only that one. */}
            <span className="seg" role="radiogroup" aria-labelledby="lang-l">
              {LANGS.map((l) => (
                <button key={l.code} type="button" role="radio" aria-label={l.name} aria-checked={lang === l.code} onClick={() => setLang(l.code)}>
                  {l.short}
                </button>
              ))}
            </span>
          </li>
          <li>
            <span id="units-l">{t.settings.units}</span>
            <span className="seg" role="radiogroup" aria-labelledby="units-l">
              {UNIT_SYSTEMS.map((u) => (
                <button
                  key={u.code}
                  type="button"
                  role="radio"
                  aria-checked={sys === u.code}
                  onClick={() => setSys(u.code)}
                >
                  {u.code === 'metric' ? t.settings.unitsMetric : t.settings.unitsImperial}
                </button>
              ))}
            </span>
          </li>
          <li>
            <span id="theme-l">{t.settings.theme}</span>
            <span className="seg" role="radiogroup" aria-labelledby="theme-l">
              {(['dark', 'auto', 'light'] as const).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}>
                  {id === 'auto' ? t.settings.auto : id === 'dark' ? t.settings.dark : t.settings.light}
                </button>
              ))}
            </span>
          </li>
          <li>
            <span id="accent-l">{t.settings.accent}</span>
            <AccentPicker labelledBy="accent-l" />
          </li>
          <li>
            <span id="rest-l">{t.settings.restTimer}</span>
            <span className="seg even" role="radiogroup" aria-labelledby="rest-l">
              {([true, false] as const).map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={restOn === v} onClick={() => setRestOn(v)}>
                  {v ? t.settings.on : t.settings.off}
                </button>
              ))}
            </span>
          </li>
        </ul>
        {/* The account and the way out, then the colophon: on a phone the name runs edge to edge
            along the bottom of the screen with the credit on it; beside the settings list it is one
            line, level with the list's last row. */}
        <div className="set-side">
          <ul className="list-rows">
            <li>
              <span>{t.settings.signedInAs}</span>
              <span>{me?.email ?? '…'}</span>
            </li>
          </ul>
          <button
            type="button"
            className={armed ? 'btn-line danger' : 'btn-line'}
            style={{ width: '100%', marginTop: 20 }}
            disabled={busy}
            onClick={() => (armed ? void signOut() : setArmed(true))}
          >
            {busy ? t.settings.signingOut : armed ? t.settings.tapSignOut : t.settings.signOut}
          </button>
          <footer className="colophon">
            {/* Five taps on the version: the viewport readout for diagnosing on a phone. */}
            <span className="num colophon-ver" onClick={onVersionTap}>
              v{__APP_VERSION__}
            </span>
            <div className="colophon-mark">
              <span className="disp" aria-hidden="true">
                Lightweight!
              </span>
              <a className="colophon-by" href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">
                crafted by jettsba ↗
              </a>
            </div>
            <p className="colophon-line">
              {/* The whole credit is the link; only the name lights up. */}
              <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">
                Lightweight! by <span className="colophon-name">jettsba</span>
              </a>
              <span className="colophon-sep" aria-hidden="true" />
              <span className="num" onClick={onVersionTap}>
                v{__APP_VERSION__}
              </span>
            </p>
          </footer>
        </div>
      </div>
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
  const t = useT();

  const reload = () => api.auth.me().then(setMe).catch(() => {});
  useEffect(() => {
    void reload();
  }, []);

  async function act(what: 'others' | 'delete') {
    setBusy(true);
    try {
      if (what === 'others') {
        await api.auth.signOutOthers();
        toast(t.account.signedOutOthers);
        await reload();
      } else {
        await api.auth.deleteAccount(confirm.trim());
        location.href = '/';
        return;
      }
    } catch (err) {
      toast.error(errText(t, err, t.common.didNotWork));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="screen">
        <div>
          <button type="button" className="link back" onClick={() => navigate('/profile')}>
            {t.account.back}
          </button>
          <h1 className="section-h disp">{t.account.title}</h1>
          {/* What the account is and where it is signed in on the left; deleting it on the right,
              apart from everything else. */}
          <div className="page-cols">
            <div>
              <ul className="list-rows">
                <li>
                  <span>{t.account.email}</span>
                  <span>{me?.email ?? '…'}</span>
                </li>
                <li>
                  <span>{t.account.signIn}</span>
                  <span>{t.account.codeByEmail}</span>
                </li>
                <li>
                  <span>{t.account.memberSince}</span>
                  <span>{me?.createdAt ? t.fmt.fullDate(me.createdAt) : '…'}</span>
                </li>
                <li>
                  <span>{t.account.signedInOn}</span>
                  <span className="num">{me ? t.account.devices(me.sessions) : '…'}</span>
                </li>
              </ul>

              <button
                type="button"
                className="btn-line"
                style={{ width: '100%', marginTop: 18 }}
                disabled={busy || (me?.sessions ?? 0) < 2}
                onClick={() => void act('others')}
              >
                {t.account.signOutOthers}
              </button>
              <p className="hint-text" style={{ marginTop: 10 }}>
                {t.account.othersHint}
              </p>
            </div>

            <div className="acc-danger">
              <h2 className="section-h disp" style={{ fontSize: 30 }}>
                {t.account.deleteTitle}
              </h2>
              <p className="hint-text">{t.account.deleteHint}</p>
              {arm ? (
                <form
                  className="field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act('delete');
                  }}
                >
                  <label htmlFor="confirm">{t.account.typeToConfirm(me?.email ?? t.account.yourEmail)}</label>
                  <input id="confirm" autoComplete="off" autoCapitalize="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                  <button type="submit" className="btn-line danger" disabled={busy || !confirm.trim()}>
                    {busy ? t.account.deleting : t.account.deleteAll}
                  </button>
                </form>
              ) : (
                <button type="button" className="btn-line danger" style={{ width: '100%' }} onClick={() => setArm(true)}>
                  {t.account.deleteTitle}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
