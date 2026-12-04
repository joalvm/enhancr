import { moveStep } from '../lib/steps';
import type { ChainActions } from '../workspace.slice';
import type { GetState, SetState } from './store-api';

function toggled(ids: readonly string[], id: string, present: boolean): string[] {
  const rest = ids.filter((entry) => entry !== id);
  return present ? [...rest, id] : rest;
}

/** Changing the chain: any change but a switch or a fold makes it the person's own, not a preset's. */
export function chainActions(set: SetState, get: GetState): ChainActions {
  return {
    add: (step) => {
      set({ steps: [...get().steps, step], opened: [...get().opened, step.id], preset: null });
    },

    remove: (id) => {
      set({
        steps: get().steps.filter((step) => step.id !== id),
        off: toggled(get().off, id, false),
        opened: toggled(get().opened, id, false),
        preset: null,
      });
    },

    move: (id, offset) => {
      set({ steps: moveStep(get().steps, id, offset), preset: null });
    },

    order: (ids) => {
      const byId = new Map(get().steps.map((step) => [step.id, step]));
      const steps = ids.flatMap((id) => {
        const step = byId.get(id);
        return step === undefined ? [] : [step];
      });

      if (steps.length === get().steps.length) {
        set({ steps, preset: null });
      }
    },

    patch: (id, change) => {
      set({
        steps: get().steps.map((step) => (step.id === id ? change(step) : step)),
        preset: null,
      });
    },

    setOn: (id, on) => set({ off: toggled(get().off, id, !on) }),
    toggleOpen: (id) => set({ opened: toggled(get().opened, id, !get().opened.includes(id)) }),

    applyPreset: (preset, steps) => {
      // The first step opens, so what the preset did is in sight at once.
      set({ steps, preset, off: [], opened: steps.slice(0, 1).map((step) => step.id) });
    },

    setOutput: (change) => set({ output: change(get().output) }),
  };
}
