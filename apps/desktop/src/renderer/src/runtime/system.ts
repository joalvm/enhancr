import type { SystemInfo } from '@contracts';
import { create } from 'zustand';
import { call } from './bridge';
import { useConnection } from './connection';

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

// The GPU probe runs once at startup, but if the backend socket beats us,
// retry once it connects — hardware evaluation never blocks the app.
useConnection.subscribe((state, prev) => {
  if (state.connected && !prev.connected) void useSystem.getState().load();
});
