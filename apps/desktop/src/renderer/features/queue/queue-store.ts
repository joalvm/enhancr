import type { IpcCommand, JobState, QueueState } from '@contracts';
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
  /** Asks the main process for something; what happens comes back as an event. */
  send: (command: IpcCommand) => Promise<unknown>;
};

const NO_LINES: readonly string[] = [];

type Set = StoreApi<QueueStore>['setState'];
type Get = StoreApi<QueueStore>['getState'];

function inOrder(jobs: readonly JobState[], ids: readonly string[]): JobState[] {
  const byId = new Map(jobs.map((job) => [job.spec.id, job]));
  const placed = ids.flatMap((id) => {
    const job = byId.get(id);
    return job === undefined ? [] : [job];
  });

  return [...placed, ...jobs.filter((job) => !ids.includes(job.spec.id))];
}

function actionsFor(set: Set, get: Get, dependencies: Dependencies): QueueActions {
  // What became of each job while a list is on its way, by id; nothing is kept once the list has landed.
  let onTheWay: Map<string, JobState | null> | null = null;

  const note = (id: string, state: JobState | null) => onTheWay?.set(id, state);

  // A refusal nobody waits for still goes to the console: it is not swallowed.
  const ask = (command: IpcCommand) => {
    void dependencies
      .send(command)
      .catch((error: unknown) => console.warn('The queue refused', command.type, error));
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
      set({ jobs: reconcile(listed, changed) });
    },

    upsert: (state) => {
      note(state.spec.id, state);

      const jobs = get().jobs;
      const index = jobs.findIndex((job) => job.spec.id === state.spec.id);

      if (index === -1) {
        set({ jobs: [...jobs, state] });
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
      const selected = get().selected === id ? null : get().selected;
      set({ jobs: get().jobs.filter((job) => job.spec.id !== id), logs, selected });
    },

    appendLog: (id, line) => {
      const kept = get().logs[id] ?? NO_LINES;
      set({ logs: { ...get().logs, [id]: [...kept.slice(1 - MAX_LOG_LINES), line] } });
    },

    setOpen: (open) => set({ open }),
    select: (selected) => set({ selected, logOpen: false }),
    setLogOpen: (logOpen) => set({ logOpen }),
    setState: (state: QueueState) => set({ mode: state.mode, whenDone: state.whenDone }),
    applyOrder: (ids) => set({ jobs: inOrder(get().jobs, ids) }),

    reorder: (ids) => {
      set({ jobs: inOrder(get().jobs, ids) });
      ask({ type: 'jobs:reorder', ids: [...ids] });
    },

    // The rest only ask: what happens arrives as an event, so nothing shows what did not happen.
    setPaused: (paused) => ask({ type: 'queue:setPaused', paused }),
    setWhenDone: (whenDone) => ask({ type: 'queue:setWhenDone', whenDone }),
    clearFinished: () => ask({ type: 'jobs:clearFinished' }),
    cancel: (id) => ask({ type: 'jobs:cancel', id }),
    retry: (id, tiled = false) => ask({ type: 'jobs:retry', id, tiled }),
    dismiss: (id) => ask({ type: 'jobs:remove', id }),
    reveal: (id) => ask({ type: 'jobs:reveal', id }),
    play: (id) => ask({ type: 'jobs:open', id }),
  };

  return actions;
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
  send: (command) => call<unknown>(command),
});
