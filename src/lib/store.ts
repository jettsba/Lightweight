import { create } from 'zustand';
import type { Bootstrap, WorkoutSummary } from '../../shared/types';
import { api, ApiError } from './api';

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
  boot: null,
  bootError: null,
  loading: false,
  summary: null,
  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      set({ boot: await api.bootstrap(), bootError: null, loading: false });
    } catch (e) {
      set({ bootError: e instanceof ApiError ? e : new ApiError(0, 'error', String(e)), loading: false });
    }
  },
  patch: (fn) => {
    const b = get().boot;
    if (b) set({ boot: fn(b) });
  },
  setSummary: (summary) => set({ summary }),
}));
