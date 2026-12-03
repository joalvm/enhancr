import type { JobState, JobStatus } from '@contracts';
import { createI18n, formatInteger, type I18nInstance, type Locale } from '@i18n';
import { formatDuration } from '../../../media/format';

const DEFAULT_I18N = createI18n('en');

export type StatusView = {
  /** What the status column says: the stage while it runs, the outcome once it has one. */
  label: string;
  /** The text color class of the status, as a full utility name. */
  text: string;
  tone: 'running' | 'done' | 'error' | 'idle';
};

const TEXT: Record<JobStatus, string> = {
  queued: 'text-secondary',
  running: 'text-accent',
  completed: 'text-success',
  failed: 'text-danger',
  cancelled: 'text-muted',
};

const TONE: Record<JobStatus, StatusView['tone']> = {
  queued: 'idle',
  running: 'running',
  completed: 'done',
  failed: 'error',
  cancelled: 'idle',
};

export function statusView(job: JobState, i18n: I18nInstance = DEFAULT_I18N): StatusView {
  return {
    label:
      job.status === 'running' && job.stage !== null
        ? i18n.t(`queue:stage.${job.stage}`)
        : i18n.t(`queue:status.${job.status}`),
    text: TEXT[job.status],
    tone: TONE[job.status],
  };
}

/** What may be done to a job, from its status alone. */
export function allows(job: JobState): {
  cancel: boolean;
  retry: boolean;
  remove: boolean;
  reveal: boolean;
} {
  return {
    cancel: job.status === 'queued' || job.status === 'running',
    retry: job.status === 'failed' || job.status === 'cancelled',
    remove: job.status !== 'running',
    reveal: job.status === 'completed',
  };
}

/** How long a finished job took, in seconds; null while it has not finished. */
function secondsTaken(job: JobState): number | null {
  return job.startedAt !== null && job.finishedAt !== null
    ? Math.max(0, (job.finishedAt - job.startedAt) / 1000)
    : null;
}

const NONE = '—';

/** The line under a job's gauge: frames while it renders, how long it took once it has, nothing in between. */
export function progressCaption(
  job: JobState,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string {
  if (job.status === 'running') {
    return job.currentFrame !== null && job.totalFrames !== null
      ? i18n.t('queue:frames', {
          frame: formatInteger(job.currentFrame, locale),
          total: formatInteger(job.totalFrames, locale),
        })
      : NONE;
  }

  if (job.status === 'completed') {
    const taken = secondsTaken(job);

    return i18n.t('queue:took', { time: taken === null ? NONE : formatDuration(taken) });
  }

  return NONE;
}
