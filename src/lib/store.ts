import { create } from 'zustand';
import type { Bootstrap, WorkoutSummary } from '../../shared/types';
import { api, ApiError } from './api';
import { dropBoot, readBoot, writeBoot } from './bootCache';

interface AppState {
  boot: Bootstrap | null;
  bootError: ApiError | null;
  loading: boolean;
  /** Summary handed from the workout screen to the finish screen, so it does not refetch. */
  summary: WorkoutSummary | null;
  load: () => Promise<void>;
  patch: (fn: (b: Bootstrap) => Bootstrap) => void;
  setSummary: (s: WorkoutSummary | null) => void;
}

export const useApp = create<AppState>((set, get) => ({
  // Drawn from the last visit at once; load() replaces it with the server's a moment later.
  boot: readBoot(),
  bootError: null,
  loading: false,
  summary: null,
  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      set({ boot: await api.bootstrap(), bootError: null, loading: false });
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'error', String(e));
      // Signed out elsewhere or expired: drop what was drawn from the cache and show sign-in.
      // Any other failure (offline, a bad gateway) keeps the cached app on screen.
      if (err.status === 401) {
        dropBoot();
        set({ boot: null, bootError: err, loading: false });
      } else set({ bootError: err, loading: false });
    }
  },
  patch: (fn) => {
    const b = get().boot;
    if (b) set({ boot: fn(b) });
  },
  setSummary: (summary) => set({ summary }),
}));

// Every change to the bootstrap (a fetch or a local patch) is what the next cold start draws.
useApp.subscribe((s, prev) => {
  if (s.boot && s.boot !== prev.boot) writeBoot(s.boot);
});
