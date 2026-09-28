import type {
  BodyField, BodySummary, Bootstrap, ExerciseLog, History, Profile, SaveExerciseBody, WorkoutDetail, WorkoutSummary,
} from '../../shared/types';

/** One row of body_metrics: every field that was filled in at that moment. */
export type BodyEntry = { id: string; measured_at: string } & Partial<Record<BodyField, number | null>>;

const TOKEN_KEY = 'lw.token';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public data?: Record<string, unknown>) {
    super(message);
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the key lives only for this page */
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'offline', "Can't reach the server. Check the connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    throw new ApiError(res.status, String(data?.error ?? 'error'), String(data?.message ?? `Request failed (${res.status})`), data ?? undefined);
  }
  return data as T;
}

export const api = {
  bootstrap: () => req<Bootstrap>('GET', '/api/bootstrap'),
  startWorkout: (dayCode: string, week: number) => req<WorkoutDetail>('POST', '/api/workouts', { dayCode, week }),
  workout: (id: string) => req<WorkoutDetail>('GET', `/api/workouts/${encodeURIComponent(id)}`),
  saveExercise: (id: string, exerciseId: string, body: SaveExerciseBody) =>
    req<{ log: ExerciseLog | null }>('PUT', `/api/workouts/${encodeURIComponent(id)}/exercises/${encodeURIComponent(exerciseId)}`, body),
  finish: (id: string) => req<WorkoutSummary>('POST', `/api/workouts/${encodeURIComponent(id)}/finish`),
  summary: (id: string) => req<WorkoutSummary>('GET', `/api/workouts/${encodeURIComponent(id)}/summary`),
  discard: (id: string) => req<{ ok: true }>('DELETE', `/api/workouts/${encodeURIComponent(id)}`),
  history: () => req<History>('GET', '/api/history'),
  /** One field at a time: the profile screen unlocks and saves a single row. */
  saveProfile: (patch: Partial<Profile>) => req<Profile>('PUT', '/api/profile', patch),
  addBody: (values: Partial<Record<BodyField, number>>) => req<{ summary: BodySummary }>('POST', '/api/body', values),
  body: () => req<{ entries: BodyEntry[]; summary: BodySummary }>('GET', '/api/body'),
};
