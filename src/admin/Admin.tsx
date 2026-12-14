import clsx from 'clsx';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtHMS } from '../lib/rest';
import { type Action, adminApi, type Day, type Detail, type Landing, type Person, type Stats } from './api';

// The owner's admin, in the app's own type and inks. Russian only: it has one reader.

type Tab = 'overview' | 'people' | 'landing' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Обзор' },
  { id: 'people', label: 'Люди' },
  { id: 'landing', label: 'Лендинг' },
  { id: 'log', label: 'Журнал' },
];
const RANGES = [7, 30, 90, 365] as const;

const fmt = new Intl.NumberFormat('ru-RU');
const n = (v: number) => fmt.format(Math.round(v));
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
const shortDay = (d: string) => `${Number(d.slice(8, 10))}.${d.slice(5, 7)}`;
const fullDate = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTime = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Where the app is: admin.* → app.*, and on a laptop the Vite page. */
const appOrigin = () =>
  location.hostname.startsWith('admin.') ? location.origin.replace('//admin.', '//app.') : location.port === '5173' ? location.origin : 'http://localhost:5173';

function useTokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return { fg: v('--fg'), muted: v('--muted'), line: v('--line-2'), accent: v('--accent'), ground: v('--ground') };
}

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <span className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </span>
  );
}

function Kpi({ value, label, sub, accent }: { value: ReactNode; label: string; sub?: string; accent?: boolean }) {
  return (
    <div className="lwa-kpi">
      <b className={clsx('disp', accent && 'acc')}>{value}</b>
      <span>{label}</span>
      {sub && <i>{sub}</i>}
    </div>
  );
}

/** A length of time in the app's one format — 12ч 05м 03с — unit letters smaller and paler, as
 *  beside every display-font number in the app. */
function Hms({ seconds }: { seconds: number }) {
  const text = fmtHMS(seconds, { h: 'ч', m: 'м', s: 'с' });
  return (
    <>
      {[...text.matchAll(/(\d+)(\D+?)(\s|$)/g)].map(([, num, u, sp], i) => (
        <span key={i}>
          {num}
          <small className="tu">{u}</small>
          {sp}
        </span>
      ))}
    </>
  );
}

function Panel({ title, aside, children, wide }: { title: string; aside?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className={clsx('lwa-panel', wide && 'wide')}>
      <header>
        <h2 className="disp">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

function DayChart({ data, bars, line }: { data: Day[]; bars?: (keyof Day)[]; line?: keyof Day }) {
  const tok = useTokens();
  const axis = { fill: tok.muted, fontSize: 11, fontFamily: 'Tektur Variable, sans-serif' };
  const tip = (
    <Tooltip
      cursor={{ fill: tok.line }}
      contentStyle={{ background: tok.ground, border: `1.5px solid ${tok.fg}`, borderRadius: 0, fontFamily: 'Tektur Variable, sans-serif', fontSize: 12 }}
      labelFormatter={(d) => shortDay(String(d))}
    />
  );
  const common = { data, margin: { top: 8, right: 8, bottom: 0, left: -18 } };
  return (
    <div className="lwa-chart">
      <ResponsiveContainer width="100%" height={180}>
        {line ? (
          <LineChart {...common}>
            <CartesianGrid stroke={tok.line} vertical={false} />
            <XAxis dataKey="day" tick={axis} tickFormatter={shortDay} tickLine={false} axisLine={{ stroke: tok.line }} minTickGap={24} />
            <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
            {tip}
            <Line type="linear" dataKey={line} name="Активные" stroke={tok.accent} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        ) : (
          <BarChart {...common}>
            <CartesianGrid stroke={tok.line} vertical={false} />
            <XAxis dataKey="day" tick={axis} tickFormatter={shortDay} tickLine={false} axisLine={{ stroke: tok.line }} minTickGap={24} />
            <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
            {tip}
            {(bars ?? []).map((k, i) => (
              <Bar key={k} dataKey={k} name={LABELS[k] ?? k} fill={i === 0 ? tok.accent : tok.muted} isAnimationActive={false} maxBarSize={18} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
const LABELS: Partial<Record<keyof Day, string>> = { signups: 'Регистрации', started: 'Начато', done: 'Завершено', views: 'Посетители', opens: 'Открыли' };

// ---------------------------------------------------------------- overview

function Overview({ stats, range, setRange }: { stats: Stats | null; range: number; setRange: (n: number) => void }) {
  if (!stats) return <Loading />;
  const { users, training, plans, platforms } = stats;
  const signups = stats.series.reduce((s, d) => s + d.signups, 0);
  const plat = [
    { key: 'iOS', n: platforms.ios },
    { key: 'Android', n: platforms.android },
    { key: 'Компьютер', n: platforms.desktop },
    { key: 'Другое', n: platforms.other },
  ];
  const platMax = Math.max(1, ...plat.map((p) => p.n));
  return (
    <>
      <div className="lwa-bar">
        <p className="lwa-note">Без твоего аккаунта, служебных и @example.com. Дни по UTC.</p>
        <Seg label="Период" value={range} onChange={setRange} options={RANGES.map((r) => ({ id: r, label: `${r} дн` }))} />
      </div>
      <div className="lwa-kpis">
        <Kpi value={n(users.total)} label="Людей" sub={`+${n(users.new7)} за неделю · +${n(users.new30)} за месяц`} accent />
        <Kpi value={n(users.dau)} label="Сегодня" sub="активны за день" />
        <Kpi value={n(users.wau)} label="За неделю" sub={`активны · ${pct(users.dau, users.mau)} день/месяц`} />
        <Kpi value={n(users.mau)} label="За месяц" sub="активны за 30 дней" />
        <Kpi value={n(training.done)} label="Тренировок" sub={training.abandoned ? `брошено ${n(training.abandoned)}` : 'завершено'} accent />
        <Kpi value={n(training.volume / 1000)} label="Тонн" sub={`${n(training.sets)} подходов`} />
        <Kpi value={<Hms seconds={training.trained} />} label="Время" sub="под железом" />
        <Kpi value={n(plans.total)} label="Планов" sub={`${n(plans.own)} своих · ${n(plans.imported)} по коду`} />
      </div>

      <div className="lwa-grid">
        <Panel title="Регистрации" aside={<span className="lwa-aside">{n(signups)} за {range} дн</span>}>
          <DayChart data={stats.series} bars={['signups']} />
        </Panel>
        <Panel title="Активные" aside={<span className="lwa-aside">люди в день</span>}>
          <DayChart data={stats.series} line="active" />
        </Panel>
        <Panel title="Тренировки" aside={<Legend items={[['acc', 'начато'], ['mut', 'завершено']]} />}>
          <DayChart data={stats.series} bars={['started', 'done']} />
        </Panel>
        <Panel title="Планы">
          <dl className="lwa-dl">
            <dt>Всего в системе</dt>
            <dd className="disp">{n(plans.total)}</dd>
            <dt>Создано самими</dt>
            <dd className="disp">{n(plans.own)}</dd>
            <dt>Импортировано по коду</dt>
            <dd className="disp">{n(plans.imported)}</dd>
            <dt>Публичных</dt>
            <dd className="disp">{n(plans.public)}</dd>
            <dt>Людей со своим планом</dt>
            <dd className="disp">{n(plans.makers)}</dd>
            <dt>Людей с импортом</dt>
            <dd className="disp">{n(plans.importers)}</dd>
            <dt>Фото упражнений</dt>
            <dd className="disp">{n(stats.photos)}</dd>
          </dl>
        </Panel>
      </div>

      <div className="lwa-grid">
        <Panel title="Удержание" wide aside={<span className="lwa-aside">вернулись: на следующий день · на 2-й неделе · на 5-й</span>}>
          <table className="lwa-table lwa-cohorts">
            <thead>
              <tr>
                <th>Неделя регистрации</th>
                <th className="r">Людей</th>
                <th className="r">День 1</th>
                <th className="r">Неделя 2</th>
                <th className="r">Неделя 5</th>
              </tr>
            </thead>
            <tbody>
              {[...stats.cohorts].reverse().map((c) => (
                <tr key={c.week}>
                  <td>с {shortDay(c.week)}</td>
                  <td className="r num">{c.size || '—'}</td>
                  {[c.d1, c.d7, c.d30].map((w, i) => (
                    <td key={i} className="r num lwa-heat" style={{ ['--h' as string]: w.of ? w.n / w.of : 0 }}>
                      {w.of ? (
                        <>
                          {pct(w.n, w.of)} <i>{w.n}/{w.of}</i>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Платформы" aside={<span className="lwa-aside">за 30 дней</span>}>
          <ul className="lwa-bars">
            {plat.map((p) => (
              <li key={p.key}>
                <span>{p.key}</span>
                <span className="lwa-meter">
                  <i style={{ width: `${(p.n / platMax) * 100}%` }} />
                </span>
                <b className="num">{p.n}</b>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <span className="lwa-legend">
      {items.map(([k, label]) => (
        <span key={k}>
          <i className={k} /> {label}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------- landing

function LandingTab({ landing, stats, range, setRange }: { landing: Landing | null; stats: Stats | null; range: number; setRange: (n: number) => void }) {
  if (!landing || !stats) return <Loading />;
  const signups = stats.series.reduce((s, d) => s + d.signups, 0);
  const table = (title: string, rows: { key: string; n: number }[], empty: string, none: string) => (
    <Panel title={title}>
      {rows.length ? (
        <ul className="lwa-bars">
          {rows.map((r) => (
            <li key={r.key}>
              <span className={clsx('lwa-key', r.key === '—' && 'none')}>{r.key === '—' ? none : r.key}</span>
              <span className="lwa-meter">
                <i style={{ width: `${(r.n / rows[0]!.n) * 100}%` }} />
              </span>
              <b className="num">{r.n}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint-text">{empty}</p>
      )}
    </Panel>
  );
  return (
    <>
      <div className="lwa-bar">
        <p className="lwa-note">Посетитель — один человек за день, без cookie. Твои визиты не считаются.</p>
        <Seg label="Период" value={range} onChange={setRange} options={RANGES.map((r) => ({ id: r, label: `${r} дн` }))} />
      </div>
      <div className="lwa-funnel">
        <Kpi value={n(landing.views)} label="Посетители" accent />
        <span className="lwa-step">{pct(landing.opens, landing.views)} →</span>
        <Kpi value={n(landing.opens)} label="Открыли приложение" />
        <span className="lwa-step">{pct(signups, landing.opens)} →</span>
        <Kpi value={n(signups)} label="Зарегистрировались" />
      </div>
      <Panel title="По дням" wide aside={<Legend items={[['acc', 'посетители'], ['mut', 'открыли приложение']]} />}>
        <DayChart data={stats.series} bars={['views', 'opens']} />
      </Panel>
      <div className="lwa-grid three">
        {table('Откуда', landing.referrers, 'Пока никого.', 'напрямую')}
        {table('Метки', landing.sources, 'Пока никого.', 'без метки')}
        {table('Языки', landing.langs, 'Пока никого.', 'не указан')}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- people

function People({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      adminApi
        .users(q)
        .then((r) => alive && setList(r.users))
        .catch((e: Error) => alive && setError(e.message));
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <>
      <div className="lwa-bar">
        <input className="xs-in lwa-search" type="search" placeholder="Почта или имя" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Поиск" />
        <span className="lwa-aside">{list ? `${list.length} ${list.length === 1 ? 'аккаунт' : 'аккаунтов'}` : ''}</span>
      </div>
      {error && <p className="field-error">{error}</p>}
      {!list ? (
        <Loading />
      ) : (
        <div className="lwa-scroll">
          <table className="lwa-table lwa-people">
            <thead>
              <tr>
                <th>Аккаунт</th>
                <th>Регистрация</th>
                <th>Последний визит</th>
                <th className="r">Дней</th>
                <th className="r">Трен.</th>
                <th className="r">Планов</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} onClick={() => onOpen(p.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(p.id)}>
                  <td>
                    <span className="lwa-who">
                      <b>{p.email}</b>
                      {p.name && <i>{p.name}</i>}
                    </span>
                    <Flags p={p} />
                  </td>
                  <td>{fullDate(p.createdAt)}</td>
                  <td>{p.lastDay ? fullDate(`${p.lastDay}T12:00:00Z`) : '—'}</td>
                  <td className="r num">{p.days}</td>
                  <td className="r num">{p.workouts}</td>
                  <td className="r num">{p.plans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Flags({ p }: { p: Pick<Person, 'owner' | 'internal' | 'marked' | 'blocked'> }) {
  return (
    <span className="lwa-flags">
      {p.owner && <em>ты</em>}
      {!p.owner && p.internal && <em>{p.marked ? 'служебный' : 'тестовый'}</em>}
      {p.blocked && <em className="bad">заблокирован</em>}
    </span>
  );
}

/** Ninety days, one square each: the shape of someone's habit at a glance. */
function Strip({ days }: { days: string[] }) {
  const set = new Set(days);
  const today = Date.now();
  const cells = Array.from({ length: 90 }, (_, i) => new Date(today - (89 - i) * 86_400_000).toISOString().slice(0, 10));
  return (
    <div className="lwa-strip" aria-label={`${days.length} дней активности за 90`}>
      {cells.map((d) => (
        <i key={d} className={set.has(d) ? 'on' : undefined} title={shortDay(d)} />
      ))}
    </div>
  );
}

function PersonPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirm, setConfirm] = useState('');
  const [arming, setArming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    adminApi
      .user(id)
      .then(setD)
      .catch((e: Error) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  async function act(action: Action) {
    setBusy(action);
    setError(null);
    try {
      await adminApi.act(id, action, action === 'delete' ? confirm : undefined);
      onChanged();
      if (action === 'delete') onClose();
      else load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="lwa-layer" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="lwa-drawer" role="dialog" aria-modal="true" aria-label={d?.email ?? 'Аккаунт'}>
        <div className="lwa-drawer-hd">
          <p className="disp">{d?.email ?? '…'}</p>
          <button type="button" className="btn-line" onClick={onClose}>
            Закрыть
          </button>
        </div>
        {!d ? (
          error ? <p className="field-error">{error}</p> : <Loading />
        ) : (
          <div className="lwa-drawer-body">
            <Flags p={d} />
            <dl className="lwa-dl">
              <dt>Имя</dt>
              <dd>{d.name ?? '—'}</dd>
              <dt>Регистрация</dt>
              <dd>{fullDate(d.createdAt)}</dd>
              <dt>Последний визит</dt>
              <dd>{d.lastDay ? fullDate(`${d.lastDay}T12:00:00Z`) : '—'}</dd>
            </dl>
            <div className="lwa-kpis small">
              <Kpi value={n(d.totals.workouts)} label="Тренировок" />
              <Kpi value={n(d.totals.volume / 1000)} label="Тонн" />
              <Kpi value={n(d.totals.sets)} label="Подходов" />
              <Kpi value={<Hms seconds={d.totals.trained} />} label="Время" />
            </div>
            <h3 className="lwa-h">Активность за 90 дней</h3>
            <Strip days={d.days} />
            <h3 className="lwa-h">Устройства</h3>
            {d.sessions.length ? (
              <ul className="lwa-list">
                {d.sessions.map((s, i) => (
                  <li key={i}>
                    <span>{PLATFORM[s.platform] ?? s.platform}</span>
                    <span className="lwa-aside">был {dateTime(s.lastSeenAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint-text">Нигде не вошел.</p>
            )}
            <h3 className="lwa-h">Планы</h3>
            {d.plans.length ? (
              <ul className="lwa-list">
                {d.plans.map((p, i) => (
                  <li key={i}>
                    <span>{p.name}</span>
                    <span className="lwa-aside">
                      {p.imported ? 'по коду' : 'свой'}
                      {p.public ? ' · публичный' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint-text">Планов нет.</p>
            )}

            {d.owner ? (
              <p className="hint-text lwa-own">Это твой аккаунт: действия над ним отсюда закрыты.</p>
            ) : (
              <>
                <h3 className="lwa-h">Действия</h3>
                <div className="lwa-actions">
                  <button type="button" className="btn-line" disabled={!!busy || !d.sessions.length} onClick={() => void act('signout')}>
                    Выйти на всех устройствах
                  </button>
                  <button type="button" className="btn-line" disabled={!!busy} onClick={() => void act(d.marked ? 'unmark' : 'mark')}>
                    {d.marked ? 'Снять «служебный»' : 'Пометить служебным'}
                  </button>
                  <button type="button" className={clsx('btn-line', !d.blocked && 'danger')} disabled={!!busy} onClick={() => void act(d.blocked ? 'unblock' : 'block')}>
                    {d.blocked ? 'Разблокировать' : 'Заблокировать'}
                  </button>
                  {arming ? (
                    <form
                      className="lwa-confirm"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void act('delete');
                      }}
                    >
                      <label htmlFor="lwa-confirm">Впиши {d.email}, чтобы удалить аккаунт и все в нем</label>
                      <input id="lwa-confirm" className="xs-in" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                      <button type="submit" className="btn-line danger" disabled={!!busy || confirm.trim().toLowerCase() !== d.email.toLowerCase()}>
                        Удалить навсегда
                      </button>
                    </form>
                  ) : (
                    <button type="button" className="btn-line danger" onClick={() => setArming(true)}>
                      Удалить аккаунт
                    </button>
                  )}
                </div>
                <p className="hint-text">
                  Блокировка завершает все сессии, и код на почту больше не приходит. Служебные аккаунты не попадают в статистику.
                </p>
              </>
            )}
            {error && <p className="field-error">{error}</p>}
          </div>
        )}
      </aside>
    </div>
  );
}
const PLATFORM: Record<string, string> = { ios: 'iPhone / iPad', android: 'Android', desktop: 'Компьютер', other: 'Другое' };

// ---------------------------------------------------------------- log

const ACTION: Record<string, string> = {
  signout: 'вышел на всех устройствах',
  block: 'заблокирован',
  unblock: 'разблокирован',
  mark: 'помечен служебным',
  unmark: 'снята пометка «служебный»',
  delete: 'удален',
};

function Log() {
  const [log, setLog] = useState<Awaited<ReturnType<typeof adminApi.log>>['log'] | null>(null);
  useEffect(() => {
    void adminApi.log().then((r) => setLog(r.log));
  }, []);
  if (!log) return <Loading />;
  if (!log.length) return <p className="hint-text lwa-empty">Действий еще не было.</p>;
  return (
    <ul className="lwa-list lwa-log">
      {log.map((l, i) => (
        <li key={i}>
          <span>
            <b>{l.email ?? '—'}</b> {ACTION[l.action] ?? l.action}
          </span>
          <span className="lwa-aside">{dateTime(l.at)}</span>
        </li>
      ))}
    </ul>
  );
}

function Loading() {
  return (
    <div className="lwa-loading" aria-busy="true">
      <div className="sk" style={{ height: 96 }} />
      <div className="sk" style={{ height: 180 }} />
    </div>
  );
}

// ---------------------------------------------------------------- shell

export function Admin() {
  const [tab, setTab] = useState<Tab>(() => (TABS.find((t) => `#${t.id}` === location.hash)?.id ?? 'overview'));
  const [range, setRange] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    history.replaceState(null, '', `#${tab}`);
  }, [tab]);
  useEffect(() => {
    let alive = true;
    setStats(null);
    setLanding(null);
    Promise.all([adminApi.stats(range), adminApi.landing(range)])
      .then(([s, l]) => {
        if (!alive) return;
        setStats(s);
        setLanding(l);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [range, tick]);

  const app = useMemo(appOrigin, []);

  return (
    <div className="lwa">
      <header className="lwa-top">
        <span className="lwa-mark disp">
          LIGHTWEIGHT <em>ADMIN</em>
        </span>
        <nav className="lwa-tabs" aria-label="Разделы">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <a className="lwa-app" href={app}>
          В приложение →
        </a>
      </header>
      <main className="lwa-main">
        {error && <p className="field-error">{error}</p>}
        {tab === 'overview' && <Overview stats={stats} range={range} setRange={setRange} />}
        {tab === 'people' && <People key={tick} onOpen={setOpen} />}
        {tab === 'landing' && <LandingTab landing={landing} stats={stats} range={range} setRange={setRange} />}
        {tab === 'log' && <Log key={tick} />}
      </main>
      <footer className="lwa-foot">v{__APP_VERSION__}</footer>
      {open && <PersonPanel id={open} onClose={() => setOpen(null)} onChanged={() => setTick((t) => t + 1)} />}
    </div>
  );
}
