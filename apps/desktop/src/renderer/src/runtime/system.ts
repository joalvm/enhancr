import type { SystemInfo } from '@contracts';
import { create } from 'zustand';
import { call } from './bridge';

type SystemStore = {
  info: SystemInfo | null;
  load: () => Promise<void>;
};

export const useSystem = create<SystemStore>((set) => ({
  info: null,
  load: async () => {
    try {
      set({ info: await call<SystemInfo>({ type: 'system:getInfo' }) });
    } catch {
      // offline backend — the UI renders "unknown hardware" placeholders
    }
  },
}));
