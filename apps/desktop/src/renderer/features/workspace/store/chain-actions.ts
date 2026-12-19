import { placeOption } from '../lib/option-list';
import type { ChainActions } from '../workspace.slice';
import { firstOpened } from './opened';
import type { GetState, SetState } from './store-api';

function toggled<K extends string>(ids: readonly K[], id: K, present: boolean): K[] {
  const rest = ids.filter((entry) => entry !== id);
  return present ? [...rest, id] : rest;
}

/** Changing the chain: any change to an option makes it the person's own, not a preset's. */
export function chainActions(set: SetState, get: GetState): ChainActions {
  return {
    setOption: (kind, step) => {
      set({ steps: placeOption(get().steps, kind, step), preset: null });
    },

    toggleOpen: (kind) =>
      set({ opened: toggled(get().opened, kind, !get().opened.includes(kind)) }),

    applyPreset: (preset, steps) => {
      // The first option opens, so what the preset did is in sight at once.
      set({ steps, preset, opened: firstOpened(steps) });
    },

    setOutput: (change) => set({ output: change(get().output) }),
  };
}
