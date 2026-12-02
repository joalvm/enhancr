import { createStore, type StoreApi } from 'zustand/vanilla';

export type WindowState = { maximized: boolean };

export type WindowStore = WindowState & {
  set: (state: WindowState) => void;
};

/** How the app's own window stands; the main process is the one that knows. */
export function createWindowStore(): StoreApi<WindowStore> {
  return createStore<WindowStore>()((set) => ({
    maximized: false,
    set,
  }));
}

export const windowStore = createWindowStore();

export function selectMaximized(state: WindowState): boolean {
  return state.maximized;
}
