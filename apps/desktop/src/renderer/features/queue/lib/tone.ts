import type { JobTone } from './status';

/** A job's state as the color of its bar. */
export const METER_TONE = {
  running: 'running',
  preparing: 'preparing',
  waiting: 'idle',
  done: 'done',
  error: 'error',
} as const satisfies Record<JobTone, 'running' | 'preparing' | 'idle' | 'done' | 'error'>;
