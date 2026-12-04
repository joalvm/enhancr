import type { JobState, QueueMode, QueueState, WhenDone } from '@contracts';

/** How many log lines stay per job — enough to read why a job failed, never unbounded. */
export const MAX_LOG_LINES = 300;

export type QueueSlice = {
  /** Jobs in the order the main process keeps them; an update replaces its entry where it stands. */
  jobs: JobState[];
  logs: Readonly<Record<string, readonly string[]>>;
  /** Whether the queue fills the window in place of the editor. */
  open: boolean;
  /** The job whose details show beside the list; null shows none. */
  selected: string | null;
  /** Whether the selected job's process log shows under its details. */
  logOpen: boolean;
  mode: QueueMode;
  whenDone: WhenDone;
};

export function initialQueueSlice(): QueueSlice {
  return {
    jobs: [],
    logs: {},
    open: false,
    selected: null,
    logOpen: false,
    mode: 'idle',
    whenDone: 'nothing',
  };
}

export type QueueActions = {
  /** Takes the list the main process keeps; a change that arrives while it is on its way wins over it. */
  load: () => Promise<void>;
  upsert: (state: JobState) => void;
  remove: (id: string) => void;
  appendLog: (id: string, line: string) => void;
  setOpen: (open: boolean) => void;
  select: (id: string | null) => void;
  setLogOpen: (open: boolean) => void;
  /** What the main process says the queue is doing. */
  setState: (state: QueueState) => void;
  /** The order the main process settled on. */
  applyOrder: (ids: readonly string[]) => void;
  /** Moves a job to another place in the list, at once on screen and then in the main process. */
  reorder: (ids: readonly string[]) => void;
  setPaused: (paused: boolean) => void;
  setWhenDone: (whenDone: WhenDone) => void;
  clearFinished: () => void;
  cancel: (id: string) => void;
  /** Asks for the job to go again; `tiled` asks for every upscale in tiles. */
  retry: (id: string, tiled?: boolean) => void;
  /** Asks the main process to take the job out of the queue. */
  dismiss: (id: string) => void;
  /** Opens the folder the finished video was written to. */
  reveal: (id: string) => void;
  /** Opens the finished video itself. */
  play: (id: string) => void;
  reset: () => void;
};
