import type { FeelingMark } from '../../shared/types';

/** What a card holds while it is being filled. Strings, because half-typed "62," is a valid moment. */
export interface CardDraft {
  weight: string;
  sets: string[];
  /** Light or Heavy as tapped; nothing tapped is saved as 'normal'. */
  feeling: FeelingMark | null;
  dropReps: string;
  /** Edited since the last successful save. */
  dirty: boolean;
  savedAt: string | null;
  /** When a set value was last typed (ms) — the start of the rest the timer counts. */
  setAt?: number;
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
    // Left on devices by the old once-per-workout Coleman toast; swept as those workouts end.
    localStorage.removeItem(`lw.light.${workoutId}`);
  } catch {
    /* nothing to clear */
  }
}
