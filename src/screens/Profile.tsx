import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { fmtDate, fmtKg } from '../../shared/format';
import { isDeload, weekOf } from '../../shared/program';
import type { BodyField } from '../../shared/types';
import { NumberSheet } from '../components/Dialogs';
import { Header } from '../components/Header';
import { Icon } from '../components/Icon';
import { api, ApiError, getToken, setToken } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useApp } from '../lib/store';
import grain from '../assets/dither/grain-w-50.png';

type Tab = 'profile' | 'data' | 'settings';

export function ProfileScreen({ tab }: { tab: Tab }) {
  return (
    <>
      <Header />
      <main className="screen">
        <nav className="tabs" aria-label="Profile sections">
          <Link to="/profile" aria-current={tab === 'profile' ? 'page' : undefined}>
            Profile
          </Link>
          <Link to="/profile/data" aria-current={tab === 'data' ? 'page' : undefined}>
            Data
          </Link>
          <Link to="/profile/settings" aria-current={tab === 'settings' ? 'page' : undefined}>
            Settings
          </Link>
        </nav>
        {tab === 'profile' && <ProfileTab />}
        {tab === 'data' && <DataTab />}
        {tab === 'settings' && <SettingsTab />}
      </main>
    </>
  );
}

function ProfileTab() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  const [name, setName] = useState(boot.profile.name ?? '');
  const [busy, setBusy] = useState(false);
  const week = weekOf(boot.plan.startDate, new Date(), boot.plan.weeks);
  const deloadNow = isDeload(boot.plan, week);
  const nextDeload = boot.plan.deloadWeeks.find((w) => w > week);

  async function save(e?: FormEvent) {
    e?.preventDefault();
    if ((boot.profile.name ?? '') === name.trim()) return;
    setBusy(true);
    try {
      const r = await api.saveProfile(name);
      patch((b) => ({ ...b, profile: { name: r.name } }));
      toast('Name saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save the name');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1 className="section-h disp">{boot.profile.name ?? 'You'}</h1>
      <form className="field" onSubmit={save}>
        <label htmlFor="name">Name</label>
        <input id="name" value={name} maxLength={40} autoComplete="given-name" enterKeyHint="done" onChange={(e) => setName(e.target.value)} onBlur={() => save()} />
      </form>
      <p className="hint-text">Used in the greeting on the home screen. Accounts and sign-in come later, when the app opens to other people.</p>
      <h2 className="section-h disp" style={{ fontSize: 30, marginTop: 30 }}>
        {boot.plan.name}
      </h2>
      <ul className="list-rows">
        <li>
          <span>Week</span>
          <b className="disp num">
            {week} / {boot.plan.weeks}
            {deloadNow ? ' · deload' : ''}
          </b>
        </li>
        <li>
          <span>Block</span>
          <span>{week <= 6 ? '1 · weeks 1–6' : '2 · weeks 7–12'}</span>
        </li>
        <li>
          <span>{nextDeload ? 'Next deload' : 'Deload weeks'}</span>
          <span className="num">{nextDeload ? `Week ${nextDeload}` : boot.plan.deloadWeeks.join(' · ')}</span>
        </li>
        <li>
          <span>Started</span>
          <span>{fmtDate(`${boot.plan.startDate}T12:00:00`)}</span>
        </li>
        <li>
          <span>Workouts logged</span>
          <b className="disp num" style={{ fontSize: 28 }}>
            {boot.doneCount}
          </b>
        </li>
        <li>
          <span>Days</span>
          <span>{boot.plan.days.map((d) => d.code).join(' · ')}</span>
        </li>
      </ul>
      {busy && <p className="muted">Saving…</p>}
    </section>
  );
}

// A front-view figure, drawn symmetric by construction: the right half as (dx, y) from the
// centre line, mirrored for the left. V-taper on purpose. viewBox 320 × 440, centre x = 160.
const HALF: [number, number][] = [
  [0, 16], [13, 18], [19, 27], [20, 41], [17, 54], [11, 63], [10, 71], [12, 80], [30, 87], [49, 94], [59, 105], [63, 121],
  [67, 142], [70, 166], [72, 190], [70, 211], [72, 222], [66, 232], [58, 229], [57, 211], [55, 189], [51, 166], [47, 147],
  [44, 141], [42, 161], [36, 189], [34, 206], [38, 226], [40, 245], [42, 271], [40, 300], [38, 326], [40, 351], [34, 390],
  [31, 410], [37, 420], [35, 428], [12, 428], [12, 410], [14, 381], [12, 351], [10, 321], [10, 300], [8, 271], [4, 251], [0, 247],
];
const BODY = (() => {
  const right = HALF.map(([dx, y]) => `${160 + dx} ${y}`);
  const left = [...HALF].reverse().slice(1, -1).map(([dx, y]) => `${160 - dx} ${y}`);
  return `M${[...right, ...left].join(' L')} Z`;
})();

/** Wide enough for the longest reading a tape gives: "104.5 cm". */
const BOX_W = 80;

const POINTS: { field: BodyField; label: string; x: number; y: number; side: 'l' | 'r' }[] = [
  { field: 'neck', label: 'Neck', x: 160, y: 76, side: 'r' },
  { field: 'chest', label: 'Chest', x: 160, y: 118, side: 'l' },
  { field: 'arm', label: 'Arm', x: 225, y: 150, side: 'r' },
  { field: 'waist', label: 'Waist', x: 160, y: 190, side: 'l' },
  { field: 'hips', label: 'Hips', x: 160, y: 228, side: 'r' },
  { field: 'thigh', label: 'Thigh', x: 134, y: 272, side: 'l' },
  { field: 'calf', label: 'Calf', x: 188, y: 352, side: 'r' },
];

function DataTab() {
  const boot = useApp((s) => s.boot)!;
  const patch = useApp((s) => s.patch);
  const [editing, setEditing] = useState<BodyField | null>(null);
  const body = boot.body;
  const bw = body.body_weight;

  async function saveField(field: BodyField, value: number) {
    const r = await api.addBody({ [field]: value });
    patch((b) => ({ ...b, body: r.summary }));
    toast(`${field === 'body_weight' ? 'Body weight' : POINTS.find((p) => p.field === field)?.label} saved`);
  }

  const label = editing === 'body_weight' ? 'Body weight' : POINTS.find((p) => p.field === editing)?.label ?? '';

  return (
    <section className="data-tab">
      <h1 className="sr-only">Body data</h1>
      <div className="bw">
        <div>
          <b className="disp">
            {bw ? fmtKg(bw.value) : '—'}
            <small>kg</small>
          </b>
          <span>{bw ? `Body weight · ${fmtDate(bw.measuredAt)}` : 'Body weight · not logged yet'}</span>
        </div>
        <button type="button" className="btn-line bone" onClick={() => setEditing('body_weight')}>
          Log
        </button>
      </div>

      <div className="figure-wrap">
        <svg className="figure" viewBox="0 0 320 440" role="group" aria-label="Body measurements. Tap a point to log it.">
          <defs>
            <pattern id="grain-tile" width="48" height="48" patternUnits="userSpaceOnUse">
              <image href={grain} width="48" height="48" />
            </pattern>
            <mask id="grain-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="440">
              <rect width="320" height="440" fill="url(#grain-tile)" />
            </mask>
          </defs>
          <path d={BODY} className="body" mask="url(#grain-mask)" opacity="0.5" />
          <path d={BODY} fill="none" stroke="var(--fg)" strokeWidth="1.5" />
          {POINTS.map((p) => {
            const v = body[p.field];
            const tx = p.side === 'r' ? 320 - BOX_W - 4 : 4;
            return (
              <g
                key={p.field}
                className={v ? 'pt' : 'pt empty'}
                role="button"
                tabIndex={0}
                aria-label={`${p.label}: ${v ? `${fmtKg(v.value)} centimetres` : 'not logged'}. Log a new value.`}
                onClick={() => setEditing(p.field)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setEditing(p.field))}
              >
                <line className="guide" x1={p.x} y1={p.y} x2={p.side === 'r' ? tx : tx + BOX_W} y2={p.y} />
                <circle cx={p.x} cy={p.y} r="4.5" />
                <rect x={tx} y={p.y - 20} width={BOX_W} height="40" />
                <text x={tx + 7} y={p.y - 6}>
                  {p.label}
                </text>
                <text className="v" x={tx + 7} y={p.y + 14}>
                  {v ? fmtKg(v.value) : '—'}
                  {v && <tspan className="u"> cm</tspan>}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="muted" style={{ margin: 0 }}>
          Centimetres. Tap a point to log a new value; history is kept.
        </p>
      </div>

      <button type="button" className="btn-line bone" style={{ width: '100%' }} onClick={() => navigate('/logs')}>
        Workout logs · charts · export
        <Icon name="forward" />
      </button>

      <NumberSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={label}
        unit={editing === 'body_weight' ? 'kg' : 'cm'}
        initial={editing ? (body[editing]?.value ?? null) : null}
        max={editing === 'body_weight' ? 400 : 300}
        onSubmit={(v) => saveField(editing!, v)}
      />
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
