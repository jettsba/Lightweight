import { create } from 'zustand';

interface UiState {
  plansOpen: boolean;
  setPlansOpen: (open: boolean) => void;
}

export const useUi = create<UiState>((set) => ({
  plansOpen: false,
  setPlansOpen: (plansOpen) => set({ plansOpen }),
}));
