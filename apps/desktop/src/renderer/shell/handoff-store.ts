import type { JobSpec } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';

type HandoffState = {
  /** A queued job's recipe on its way back to the editor; null once the editor has taken it. */
  recipe: JobSpec | null;
};

export type HandoffStore = HandoffState & {
  edit: (spec: JobSpec) => void;
  clear: () => void;
};

/** Carries a job from the queue back to the editor, the one way the two meet. */
function createHandoffStore(): StoreApi<HandoffStore> {
  return createStore<HandoffStore>()((set) => ({
    recipe: null,
    edit: (recipe) => set({ recipe }),
    clear: () => set({ recipe: null }),
  }));
}

export const handoffStore = createHandoffStore();
