import type { JobSpec, VideoProbe } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../../bridge/bridge';
import { blockOf, moveStep } from './lib/steps';
import {
  initialWorkspaceSlice,
  type WorkspaceActions,
  type WorkspaceDeps,
  type WorkspaceSlice,
} from './workspace.slice';

export type WorkspaceStore = WorkspaceSlice & WorkspaceActions;

type Set = StoreApi<WorkspaceStore>['setState'];
type Get = StoreApi<WorkspaceStore>['getState'];

function actionsFor(set: Set, get: Get, deps: WorkspaceDeps): WorkspaceActions {
  return {
    open: async (path) => {
      set({ source: path, probe: null, probeFailed: false });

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
        void get().open(source);
      }
    },

    add: (step) => {
      set({ steps: [...get().steps, step] });
    },

    remove: (id) => {
      set({ steps: get().steps.filter((step) => step.id !== id) });
    },

    move: (id, offset) => {
      set({ steps: moveStep(get().steps, id, offset) });
    },

    patch: (id, change) => {
      set({ steps: get().steps.map((step) => (step.id === id ? change(step) : step)) });
    },

    setOutput: (change) => {
      set({ output: change(get().output) });
    },

    submit: async () => {
      const { source, steps, output } = get();

      // The button already says what is missing; this keeps a chain that is not ready from ever leaving.
      if (source === null || blockOf(steps, true) !== null) {
        return false;
      }

      const spec: JobSpec = {
        id: crypto.randomUUID(),
        inputPath: source,
        output,
        steps,
        createdAt: Date.now(),
      };

      try {
        await deps.createJob(spec);

        return true;
      } catch {
        return false; // the chain stays as it was, so the job can be queued again
      }
    },
  };
}

export function createWorkspaceStore(deps: WorkspaceDeps): StoreApi<WorkspaceStore> {
  return createStore<WorkspaceStore>()((set, get) => ({
    ...initialWorkspaceSlice(),
    ...actionsFor(set, get, deps),
  }));
}

/** The chain being set up, wired to the main process through the bridge. */
export const workspaceStore = createWorkspaceStore({
  probe: (path) => call<VideoProbe>({ type: 'media:probe', path }),
  createJob: (spec) => call<JobSpec>({ type: 'jobs:create', spec }),
});
