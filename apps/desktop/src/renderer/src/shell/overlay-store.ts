import { createStore, type StoreApi } from 'zustand/vanilla';

export type Overlay = 'models' | 'settings';

export type OverlayState = { open: Overlay | null };

export type OverlayStore = OverlayState & {
  show: (overlay: Overlay) => void;
  hide: () => void;
};

/** Which dialog is on screen; one at a time, as in any desktop app. */
export function createOverlayStore(): StoreApi<OverlayStore> {
  return createStore<OverlayStore>()((set) => ({
    open: null,
    show: (overlay) => set({ open: overlay }),
    hide: () => set({ open: null }),
  }));
}

export const overlayStore = createOverlayStore();

export function selectOverlay(state: OverlayState): Overlay | null {
  return state.open;
}

export function selectShow(state: OverlayStore): OverlayStore['show'] {
  return state.show;
}
