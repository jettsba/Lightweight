import type { Feeling } from '../../shared/types';

/** What a card holds while it is being filled. Strings, because half-typed "62," is a valid moment. */
export interface CardDraft {
  weight: string;
  sets: string[];
  feeling: Feeling | null;
  dropReps: string;
  /** Edited since the last successful save. */
  dirty: boolean;
  savedAt: string | null;
}

const key = (workoutId: string) => `lw.draft.${workoutId}`;

export function loadDrafts(workoutId: string): Record<string, CardDraft> {
  try {
    return JSON.parse(localStorage.getItem(key(workoutId)) ?? '{}') as Record<string, CardDraft>;
  } catch {
    return {};
  }
}

export function saveDrafts(workoutId: string, drafts: Record<string, CardDraft>): void {
  try {
    localStorage.setItem(key(workoutId), JSON.stringify(drafts));
  } catch {
    /* private mode or full storage: the server copy still holds every saved card */
  }
}

export function clearDrafts(workoutId: string): void {
  try {
    localStorage.removeItem(key(workoutId));
    localStorage.removeItem(`lw.light.${workoutId}`);
  } catch {
    /* nothing to clear */
  }
}

/** The Coleman line shows once per workout, not on every Light tap. */
export function firstLightOf(workoutId: string): boolean {
  try {
    const k = `lw.light.${workoutId}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, '1');
    return true;
  } catch {
    return false;
  }
}
