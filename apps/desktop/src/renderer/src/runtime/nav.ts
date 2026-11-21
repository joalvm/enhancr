import { create } from 'zustand';

export type ViewId = 'job' | 'queue' | 'models' | 'settings';

type NavStore = {
  view: ViewId;
  setView: (view: ViewId) => void;
};

export const useNav = create<NavStore>((set) => ({
  view: 'job',
  setView: (view) => set({ view }),
}));
