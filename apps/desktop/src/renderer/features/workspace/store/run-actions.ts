import type { JobSpec } from '@contracts';
import { onSteps } from '../lib/steps';
import { blockOfVideo } from '../lib/submit-block';
import type { RunActions, WorkspaceDeps } from '../workspace.slice';
import type { GetState, SetState } from './store-api';

/** Opening a video and handing the chain to the queue. */
export function runActions(set: SetState, get: GetState, deps: WorkspaceDeps): RunActions {
  const actions: RunActions = {
    open: async (path) => {
      // A preview belongs to the video it was made from.
      if (get().preview !== null) {
        void deps.cancelPreview().catch(() => undefined);
      }

      set({ source: path, probe: null, probeFailed: false, preview: null, view: 'original' });

      try {
        const probe = await deps.probe(path);

        // A slower answer for a video the user already replaced is dropped.
        if (get().source === path) {
          set({ probe });
        }
      } catch {
        if (get().source === path) {
          set({ probeFailed: true });
        }
      }
    },

    // A video dropped while the backend was still starting was refused, not unreadable.
    refresh: () => {
      const { source, probe, probeFailed } = get();

      if (source !== null && (probe === null || probeFailed)) {
        void actions.open(source);
      }
    },

    load: async (spec) => {
      set({
        steps: spec.steps,
        output: spec.output,
        off: [],
        opened: spec.steps.slice(0, 1).map((step) => step.id),
        preset: null,
      });

      if (get().source !== spec.inputPath) {
        await actions.open(spec.inputPath);
      }
    },

    submit: async (start) => {
      const { source, probe, steps, off, output } = get();

      // The buttons already say what is missing; this keeps a chain that is not ready from ever leaving.
      if (source === null || blockOfVideo(probe, steps, off, true) !== null) {
        return false;
      }

      const spec: JobSpec = {
        id: crypto.randomUUID(),
        inputPath: source,
        output,
        steps: onSteps(steps, off),
        createdAt: Date.now(),
      };

      try {
        await deps.createJob(spec, start);
        return true;
      } catch {
        return false; // the chain stays as it was, so the job can be queued again
      }
    },
  };

  return actions;
}
