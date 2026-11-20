import { create } from 'zustand';

export type ViewId = 'queue' | 'interpolate' | 'upscale' | 'restore' | 'models' | 'settings';

type NavStore = {
  view: ViewId;
  setView: (view: ViewId) => void;
};

export const useNav = create<NavStore>((set) => ({
  view: 'queue',
  setView: (view) => set({ view }),
}));
