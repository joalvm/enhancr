import type { JobSpec } from '@contracts';
import { optionsInOrder } from '../lib/option-list';
import { blockOfVideo } from '../lib/submit-block';
import type { RunActions, WorkspaceDeps } from '../workspace.slice';
import { firstOpened } from './opened';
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
      // A step the list cannot show as an option is not taken back: nothing runs unseen.
      const steps = optionsInOrder(spec.steps);

      set({ steps, output: spec.output, opened: firstOpened(steps), preset: null });

      if (get().source !== spec.inputPath) {
        await actions.open(spec.inputPath);
      }
    },

    submit: async (start) => {
      const { source, probe, steps, output } = get();

      // The buttons already say what is missing; this keeps a chain that is not ready from ever leaving.
      if (source === null || blockOfVideo(probe, steps, true) !== null) {
        return false;
      }

      // The chain goes as it stands: the queue gets exactly the options that are on.
      const spec: JobSpec = {
        id: crypto.randomUUID(),
        inputPath: source,
        output,
        steps,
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
