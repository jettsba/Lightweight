import type { PlanDoc } from '../../shared/plan';
import type {
  BodyField, BodySummary, Bootstrap, ExerciseLog, History, Profile, SaveExerciseBody, WorkoutDetail, WorkoutSummary,
} from '../../shared/types';
import { dropBoot } from './bootCache';
import { dropCache, useCached, warm } from './cache';

/** One row of body_metrics: every field that was filled in at that moment. */
export type BodyEntry = { id: string; measured_at: string } & Partial<Record<BodyField, number | null>>;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public data?: Record<string, unknown>) {
    super(message);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const raw = body instanceof Blob;
  if (body !== undefined) headers['content-type'] = raw ? body.type : 'application/json';
  let res: Response;
  try {
    // The session is an HttpOnly cookie, so nothing here ever handles a credential.
    res = await fetch(path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'offline', "Can't reach the server. Check the connection and try again.");
  }
  // A write may change anything a page read: drop what is cached once the server answered,
  // even with an error, since it may have got halfway.
  if (method !== 'GET') dropCache();
  const data = res.status === 204 ? null : ((await res.json().catch(() => null)) as Record<string, unknown> | null);
  if (!res.ok) {
    throw new ApiError(res.status, String(data?.error ?? 'error'), String(data?.message ?? `Request failed (${res.status})`), data ?? undefined);
  }
  return data as T;
}

export const api = {
  bootstrap: () => req<Bootstrap>('GET', '/api/bootstrap'),
  startWorkout: (dayCode: string, week: number, date: string) => req<WorkoutDetail>('POST', '/api/workouts', { dayCode, week, date }),
  workout: (id: string) => req<WorkoutDetail>('GET', `/api/workouts/${encodeURIComponent(id)}`),
  saveExercise: (id: string, exerciseId: string, body: SaveExerciseBody) =>
    req<{ log: ExerciseLog | null }>('PUT', `/api/workouts/${encodeURIComponent(id)}/exercises/${encodeURIComponent(exerciseId)}`, body),
  finish: (id: string) => req<WorkoutSummary>('POST', `/api/workouts/${encodeURIComponent(id)}/finish`),
  summary: (id: string) => req<WorkoutSummary>('GET', `/api/workouts/${encodeURIComponent(id)}/summary`),
  discard: (id: string) => req<{ ok: true }>('DELETE', `/api/workouts/${encodeURIComponent(id)}`),
  history: () => req<History>('GET', '/api/history'),
  activatePlan: (id: string) => req<{ ok: true }>('POST', `/api/plans/${encodeURIComponent(id)}/activate`),
  plan: (id: string) => req<PlanDoc>('GET', `/api/plans/${encodeURIComponent(id)}`),
  createPlan: (doc: PlanDoc) => req<{ id: string }>('POST', '/api/plans', doc),
  savePlan: (id: string, doc: PlanDoc) => req<{ ok: true }>('PUT', `/api/plans/${encodeURIComponent(id)}`, doc),
  duplicatePlan: (id: string, name: string) => req<{ id: string }>('POST', `/api/plans/${encodeURIComponent(id)}/duplicate`, { name }),
  deletePlan: (id: string) => req<{ ok: true }>('DELETE', `/api/plans/${encodeURIComponent(id)}`),
  publishPlan: (id: string, weights: boolean) => req<{ code: string }>('POST', `/api/plans/${encodeURIComponent(id)}/publish`, { weights }),
  unpublishPlan: (id: string) => req<{ ok: true }>('POST', `/api/plans/${encodeURIComponent(id)}/unpublish`),
  shared: (code: string) => req<{ doc: PlanDoc; author: string | null; weights: boolean }>('GET', `/api/shared/${encodeURIComponent(code)}`),
  importShared: (code: string, replace = false) =>
    req<{ id: string; replaced: boolean }>('POST', `/api/shared/${encodeURIComponent(code)}/import`, { replace }),
  uploadPhoto: (photo: Blob) => req<{ id: string }>('POST', '/api/media', photo),
  /** Only the tips and the photo: what the info sheet edits, mid-workout too. */
  saveInfo: (exerciseId: string, info: { tips: string; photoId: string | null }) =>
    req<{ planId: string; tips: string; photoId: string | null }>('PUT', `/api/exercises/${encodeURIComponent(exerciseId)}/info`, info),
  exerciseNames: () => req<{ names: string[] }>('GET', '/api/exercise-names'),
  /** One field at a time: the profile screen unlocks and saves a single row. */
  saveProfile: (patch: Partial<Profile>) => req<Profile>('PUT', '/api/profile', patch),
  addBody: (values: Partial<Record<BodyField, number>>) => req<{ summary: BodySummary }>('POST', '/api/body', values),
  body: (all = false) => req<{ entries: BodyEntry[]; summary: BodySummary }>('GET', all ? '/api/body?all=1' : '/api/body'),

  auth: {
    requestCode: (email: string) => req<null>('POST', '/api/auth/code', { email }),
    // Whatever another account left cached on this device goes the moment one signs in or out.
    verify: (email: string, code: string) => req<{ email: string }>('POST', '/api/auth/session', { email, code }).finally(dropBoot),
    signOut: () => req<null>('DELETE', '/api/auth/session').finally(dropBoot),
    me: () => req<{ email: string | null; createdAt: string | null; sessions: number }>('GET', '/api/auth/me'),
    signOutOthers: () => req<null>('DELETE', '/api/auth/sessions'),
    deleteAccount: (email: string) => req<null>('DELETE', '/api/auth/account', { email }).finally(dropBoot),
  },
};

/** The journal and the body log, cached across the profile tabs (see cache.ts). */
const readHistory = () => api.history();
const readBody = () => api.body(true).then((r) => r.entries);
export const useHistory = () => useCached('history', readHistory);
export const useBodyEntries = () => useCached('body', readBody);
/** Both, fetched ahead while any profile tab is open, so the next tab has them on its first paint. */
export function warmProfile() {
  warm('history', readHistory);
  warm('body', readBody);
}
