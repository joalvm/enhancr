import type { JobState, QueueMode, WhenDone } from '@contracts';
import { isFinished, isOpen, type Tally, tallyOf } from './lib/status';
import type { QueueSlice } from './queue.slice';

const NO_LINES: readonly string[] = [];

export function selectJobs(state: QueueSlice): readonly JobState[] {
  return state.jobs;
}

export function selectQueueOpen(state: QueueSlice): boolean {
  return state.open;
}

/**
 * The job the details are about: the one chosen while it is still listed, otherwise the
 * last the GPU started — the running one, or the one that just finished — otherwise the
 * first. The queue never opens on an empty panel, nor jumps away when a job ends.
 */
export function selectShown(state: QueueSlice): string | null {
  const chosen = state.jobs.find((job) => job.spec.id === state.selected);
  const shown = chosen ?? lastStarted(state.jobs) ?? state.jobs[0];

  return shown?.spec.id ?? null;
}

function lastStarted(jobs: readonly JobState[]): JobState | undefined {
  return jobs.reduce<JobState | undefined>(
    (latest, job) =>
      job.startedAt !== null && job.startedAt > (latest?.startedAt ?? -1) ? job : latest,
    undefined,
  );
}

export function selectLogOpen(state: QueueSlice): boolean {
  return state.logOpen;
}

export function selectMode(state: QueueSlice): QueueMode {
  return state.mode;
}

export function selectWhenDone(state: QueueSlice): WhenDone {
  return state.whenDone;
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

/** Jobs still to be done, the running one included. */
export function selectOpenCount(state: QueueSlice): number {
  return state.jobs.filter((job) => isOpen(job.status)).length;
}

/** Where the running job stands among those still to be done, from 1; 0 with none running. */
export function selectActivePlace(state: QueueSlice): number {
  return (
    state.jobs.filter((job) => isOpen(job.status)).findIndex((job) => job.status === 'running') + 1
  );
}

/** Where a waiting job stands among those waiting, from 1; 0 for one that is not waiting. */
export function selectPlaceOf(id: string): (state: QueueSlice) => number {
  return (state) =>
    state.jobs.filter((job) => job.status === 'queued').findIndex((job) => job.spec.id === id) + 1;
}

/** Jobs that are done or called off, which "Clear finished" takes away. */
export function selectFinishedCount(state: QueueSlice): number {
  return state.jobs.filter((job) => isFinished(job.status)).length;
}

export function selectTally(kind: Tally): (state: QueueSlice) => number {
  return (state) => state.jobs.filter((job) => tallyOf(job) === kind).length;
}
