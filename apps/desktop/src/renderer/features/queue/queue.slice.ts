import type { JobState } from '@contracts';

/** How many log lines stay per job — enough to read why a job failed, never unbounded. */
export const MAX_LOG_LINES = 300;

export type QueueSlice = {
  /** Jobs in the order they were created; an update replaces its entry where it stands. */
  jobs: JobState[];
  logs: Readonly<Record<string, readonly string[]>>;
  /** Whether the queue drawer is expanded over the viewer. */
  open: boolean;
};

export function initialQueueSlice(): QueueSlice {
  return { jobs: [], logs: {}, open: false };
}

export type QueueActions = {
  /** Takes the list the main process keeps; a change that arrives while it is on its way wins over it. */
  load: () => Promise<void>;
  upsert: (state: JobState) => void;
  remove: (id: string) => void;
  appendLog: (id: string, line: string) => void;
  setOpen: (open: boolean) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
  /** Asks the main process to take the job out of the queue. */
  dismiss: (id: string) => void;
  /** Opens the folder the finished video was written to. */
  reveal: (id: string) => void;
  reset: () => void;
};
