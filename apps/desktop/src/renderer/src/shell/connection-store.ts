import { createStore, type StoreApi } from 'zustand/vanilla';

export type ConnectionState = { connected: boolean };

export type ConnectionStore = ConnectionState & {
  set: (connected: boolean) => void;
};

/** Whether the backend answered — the only thing several features need to know about it. */
export function createConnectionStore(): StoreApi<ConnectionStore> {
  return createStore<ConnectionStore>()((set) => ({
    connected: false,
    set: (connected) => set({ connected }),
  }));
}

export const connectionStore = createConnectionStore();

export function selectConnected(state: ConnectionState): boolean {
  return state.connected;
}
