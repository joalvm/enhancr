import type { JobState, QueueMode } from '@contracts';
import { isOpen, toneOf } from './status';

/** Everything a person can do to a job, from its row, its details or its menu. */
export type JobAction =
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'details'
  | 'remove'
  | 'edit'
  | 'runNow'
  | 'reveal'
  | 'open'
  | 'retry'
  | 'log'
  | 'moveUp'
  | 'toEnd';

/** What a job offers: one action on its row, two under its details; the second may undo work. */
export type JobActions = {
  row: JobAction;
  first: JobAction;
  second: JobAction;
  danger: boolean;
};

function hold(mode: QueueMode): JobAction {
  return mode === 'paused' ? 'resume' : 'pause';
}

export function actionsOf(job: JobState, mode: QueueMode): JobActions {
  switch (job.status) {
    case 'running':
      return {
        row: toneOf(job) === 'preparing' ? 'details' : hold(mode),
        first: hold(mode),
        second: 'cancel',
        danger: true,
      };
    case 'queued':
      return { row: 'remove', first: 'edit', second: 'runNow', danger: false };
    case 'completed':
      return { row: 'reveal', first: 'reveal', second: 'open', danger: false };
    case 'failed':
      return { row: 'retry', first: 'log', second: 'retry', danger: false };
    default:
      return { row: 'retry', first: 'remove', second: 'retry', danger: false };
  }
}

/** The moves in a job's menu: a waiting one can change place, a running one can only stop. */
export function moreOf(job: JobState): JobAction[] {
  if (job.status === 'running') {
    return ['cancel'];
  }

  return job.status === 'queued' ? ['moveUp', 'toEnd', 'remove'] : ['remove'];
}

/** Under the details the reveal says where it goes; on a row one word is enough. */
export function longLabelKey(action: JobAction): JobAction | 'revealLong' {
  return action === 'reveal' ? 'revealLong' : action;
}

function ids(jobs: readonly JobState[]): string[] {
  return jobs.map((job) => job.spec.id);
}

/** The order with one job a place earlier; the same order when it is already first. */
export function movedUp(jobs: readonly JobState[], id: string): string[] {
  const order = ids(jobs);
  const at = order.indexOf(id);
  const before = order[at - 1];

  if (at <= 0 || before === undefined) {
    return order;
  }

  order[at - 1] = id;
  order[at] = before;
  return order;
}

export function movedToEnd(jobs: readonly JobState[], id: string): string[] {
  return [...ids(jobs).filter((entry) => entry !== id), id];
}

/** The order with one job right after the one on the GPU, ahead of everything else still waiting. */
export function movedNext(jobs: readonly JobState[], id: string): string[] {
  const rest = jobs.filter((job) => job.spec.id !== id);
  const at = rest.findIndex((job) => job.status === 'queued');
  const order = ids(rest);

  order.splice(at === -1 ? order.length : at, 0, id);
  return order;
}

/** Whether the job may be dragged to another place: only work that has not started. */
export function canMove(job: JobState): boolean {
  return isOpen(job.status) && job.status !== 'running';
}
