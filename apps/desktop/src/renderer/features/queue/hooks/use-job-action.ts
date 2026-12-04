import type { JobState } from '@contracts';
import { useCallback } from 'react';
import { handoffStore } from '../../../shell/handoff-store';
import { type JobAction, movedNext, movedToEnd, movedUp } from '../lib/actions';
import { queueStore } from '../queue-store';

type Act = (job: JobState) => void;

const ACTS: Record<JobAction, Act> = {
  pause: () => queueStore.getState().setPaused(true),
  resume: () => queueStore.getState().setPaused(false),
  cancel: (job) => queueStore.getState().cancel(job.spec.id),
  details: (job) => queueStore.getState().select(job.spec.id),
  remove: (job) => queueStore.getState().dismiss(job.spec.id),
  edit: (job) => {
    // The recipe goes back to the editor, which takes it from there.
    handoffStore.getState().edit(job.spec);
    queueStore.getState().setOpen(false);
  },
  runNow: (job) => {
    const queue = queueStore.getState();

    queue.reorder(movedNext(queue.jobs, job.spec.id));

    if (queue.mode !== 'running') {
      queue.setPaused(false);
    }
  },
  reveal: (job) => queueStore.getState().reveal(job.spec.id),
  open: (job) => queueStore.getState().play(job.spec.id),
  retry: (job) => queueStore.getState().retry(job.spec.id),
  log: (job) => {
    queueStore.getState().select(job.spec.id);
    queueStore.getState().setLogOpen(true);
  },
  moveUp: (job) => queueStore.getState().reorder(movedUp(queueStore.getState().jobs, job.spec.id)),
  toEnd: (job) =>
    queueStore.getState().reorder(movedToEnd(queueStore.getState().jobs, job.spec.id)),
};

/** Does what an action names to a job, wherever it was asked for. */
export function useJobAction(): (action: JobAction, job: JobState) => void {
  return useCallback((action: JobAction, job: JobState) => ACTS[action](job), []);
}
