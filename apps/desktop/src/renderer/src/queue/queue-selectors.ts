import type { JobState } from '@contracts';
import type { QueueActions, QueueSlice } from './queue.slice';

const NO_LINES: readonly string[] = [];

export function selectJobs(state: QueueSlice): readonly JobState[] {
  return state.jobs;
}

export function selectQueueOpen(state: QueueSlice): boolean {
  return state.open;
}

/** The job on the GPU right now, or null — the same object until it changes. */
export function selectActiveJob(state: QueueSlice): JobState | null {
  return state.jobs.find((job) => job.status === 'running') ?? null;
}

export function selectJobFor(id: string): (state: QueueSlice) => JobState | undefined {
  return (state) => state.jobs.find((job) => job.spec.id === id);
}

export function selectLogsFor(id: string): (state: QueueSlice) => readonly string[] {
  return (state) => state.logs[id] ?? NO_LINES;
}

export function selectJobCount(state: QueueSlice): number {
  return state.jobs.length;
}

export function selectSetQueueOpen(state: QueueActions): QueueActions['setOpen'] {
  return state.setOpen;
}

export function selectCancelJob(state: QueueActions): QueueActions['cancel'] {
  return state.cancel;
}

export function selectRetryJob(state: QueueActions): QueueActions['retry'] {
  return state.retry;
}

export function selectDismissJob(state: QueueActions): QueueActions['dismiss'] {
  return state.dismiss;
}

export function selectRevealJob(state: QueueActions): QueueActions['reveal'] {
  return state.reveal;
}
