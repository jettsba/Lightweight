// The admin's calls (api/admin.ts). Same-origin on admin.*, the owner's session cookie riding along.

export interface Day {
  day: string;
  signups: number;
  active: number;
  started: number;
  done: number;
  views: number;
  opens: number;
}

export interface Window {
  n: number;
  of: number;
}

export interface Stats {
  today: string;
  range: number;
  users: { total: number; new1: number; new7: number; new30: number; dau: number; wau: number; mau: number };
  training: { done: number; abandoned: number; sets: number; volume: number; trained: number };
  plans: { total: number; own: number; imported: number; public: number; makers: number; importers: number };
  photos: number;
  platforms: { ios: number; android: number; desktop: number; other: number };
  series: Day[];
  cohorts: { week: string; size: number; d1: Window; d7: Window; d30: Window }[];
}

export interface Landing {
  range: number;
  views: number;
  opens: number;
  referrers: { key: string; n: number }[];
  sources: { key: string; n: number }[];
  langs: { key: string; n: number }[];
}

export interface Person {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  lastDay: string | null;
  days: number;
  workouts: number;
  plans: number;
  sessions: number;
  internal: boolean;
  marked: boolean;
  blocked: boolean;
  owner: boolean;
}

export interface Detail extends Omit<Person, 'sessions' | 'days' | 'plans'> {
  totals: { workouts: number; sets: number; trained: number; volume: number };
  sessions: { createdAt: string; lastSeenAt: string; platform: string }[];
  days: string[];
  plans: { name: string; imported: boolean; public: boolean }[];
}

export type Action = 'signout' | 'block' | 'unblock' | 'mark' | 'unmark' | 'delete';

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await r.json().catch(() => ({}))) as { message?: string };
  if (!r.ok) throw new Error(data.message ?? `HTTP ${r.status}`);
  return data as T;
}

export const adminApi = {
  stats: (days: number) => req<Stats>('GET', `/api/admin/stats?days=${days}`),
  landing: (days: number) => req<Landing>('GET', `/api/admin/landing?days=${days}`),
  users: (q: string) => req<{ users: Person[] }>('GET', `/api/admin/users?q=${encodeURIComponent(q)}`),
  user: (id: string) => req<Detail>('GET', `/api/admin/users/${encodeURIComponent(id)}`),
  act: (id: string, action: Action, confirm?: string) =>
    req<{ ok: true }>('POST', `/api/admin/users/${encodeURIComponent(id)}/${action}`, confirm ? { confirm } : {}),
  log: () => req<{ log: { at: string; action: string; email: string | null; detail: string | null }[] }>('GET', '/api/admin/log'),
};
