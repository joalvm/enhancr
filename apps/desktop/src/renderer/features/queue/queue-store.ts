import type { JobState } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../../bridge/bridge';
import { reconcile } from './lib/reconcile';
import {
  initialQueueSlice,
  MAX_LOG_LINES,
  type QueueActions,
  type QueueSlice,
} from './queue.slice';

export type QueueStore = QueueSlice & QueueActions;

type Dependencies = {
  list: () => Promise<JobState[]>;
  cancel: (id: string) => Promise<unknown>;
  retry: (id: string) => Promise<unknown>;
  dismiss: (id: string) => Promise<unknown>;
  reveal: (id: string) => Promise<unknown>;
};

const NO_LINES: readonly string[] = [];

type Set = StoreApi<QueueStore>['setState'];
type Get = StoreApi<QueueStore>['getState'];

function actionsFor(set: Set, get: Get, dependencies: Dependencies): QueueActions {
  // What became of each job while a list is on its way, by id; nothing is kept once the list has landed.
  let onTheWay: Map<string, JobState | null> | null = null;

  const note = (id: string, state: JobState | null) => onTheWay?.set(id, state);

  // A refusal nobody waits for still goes to the console: it is not swallowed.
  const ask = (action: 'cancel' | 'retry' | 'dismiss' | 'reveal', id: string) => {
    void dependencies[action](id).catch((error: unknown) =>
      console.warn(`The queue could not ${action} the job`, id, error),
    );
  };

  const actions: QueueActions = {
    reset: () => {
      onTheWay = null;
      set({ ...initialQueueSlice(), ...actions }, true);
    },

    load: async () => {
      const changed = new Map<string, JobState | null>();
      onTheWay = changed;
      let listed: JobState[];

      try {
        listed = await dependencies.list();
      } finally {
        if (onTheWay === changed) {
          onTheWay = null;
        }
      }

      // The list was taken before the main process answered: whatever arrived since knows better.
      set({ jobs: reconcile(listed, changed).sort(byArrival) });
    },

    upsert: (state) => {
      note(state.spec.id, state);

      const jobs = get().jobs;
      const index = jobs.findIndex((job) => job.spec.id === state.spec.id);

      if (index === -1) {
        set({ jobs: [...jobs, state].sort(byArrival) });

        return;
      }

      // Replaced where it stands: a progress tick must not move the row under the pointer.
      const next = [...jobs];
      next[index] = state;
      set({ jobs: next });
    },

    remove: (id) => {
      note(id, null);

      const logs = { ...get().logs };
      delete logs[id];
      set({ jobs: get().jobs.filter((job) => job.spec.id !== id), logs });
    },

    appendLog: (id, line) => {
      const kept = get().logs[id] ?? NO_LINES;
      set({ logs: { ...get().logs, [id]: [...kept.slice(1 - MAX_LOG_LINES), line] } });
    },

    setOpen: (open) => {
      set({ open });
    },

    // The four below only ask: what happens arrives as an event, so the row never shows what did not happen.
    cancel: (id) => ask('cancel', id),
    retry: (id) => ask('retry', id),
    dismiss: (id) => ask('dismiss', id),
    reveal: (id) => ask('reveal', id),
  };

  return actions;
}

function byArrival(a: JobState, b: JobState): number {
  return a.spec.createdAt - b.spec.createdAt;
}

export function createQueueStore(dependencies: Dependencies): StoreApi<QueueStore> {
  return createStore<QueueStore>()((set, get) => ({
    ...initialQueueSlice(),
    ...actionsFor(set, get, dependencies),
  }));
}

/** The app's queue, wired to the main process through the bridge. */
export const queueStore = createQueueStore({
  list: () => call<JobState[]>({ type: 'jobs:list' }),
  cancel: (id) => call<unknown>({ type: 'jobs:cancel', id }),
  retry: (id) => call<unknown>({ type: 'jobs:retry', id }),
  dismiss: (id) => call<unknown>({ type: 'jobs:remove', id }),
  reveal: (id) => call<unknown>({ type: 'jobs:reveal', id }),
});
