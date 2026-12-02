import type { SystemInfo } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../bridge/bridge';

export type SystemState = { info: SystemInfo | null };

export type SystemActions = { load: () => Promise<void> };

export type SystemStore = SystemState & SystemActions;

type Dependencies = { fetchInfo: () => Promise<SystemInfo> };

/** The machine as the backend sees it: GPU, interpreter, runtime binaries. */
export function createSystemStore(dependencies: Dependencies): StoreApi<SystemStore> {
  return createStore<SystemStore>()((set) => ({
    info: null,
    load: async () => {
      try {
        set({ info: await dependencies.fetchInfo() });
      } catch {
        set({ info: null }); // the backend is not there yet; the next connection asks again
      }
    },
  }));
}

export function selectGpu(state: SystemState): SystemInfo['gpus'][number] | undefined {
  return state.info?.gpus[0];
}

export function selectSystemInfo(state: SystemState): SystemInfo | null {
  return state.info;
}

/** The machine as the backend sees it. */
export const systemStore = createSystemStore({
  fetchInfo: () => call<SystemInfo>({ type: 'system:getInfo' }),
});
