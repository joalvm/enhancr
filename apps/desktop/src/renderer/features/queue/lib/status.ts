import type { JobState, JobStatus, QueueMode } from '@contracts';
import { createI18n, formatPercent, formatSpeed, type I18nInstance, type Locale } from '@i18n';
import { formatDuration, formatSize } from '../../../media/format';

const DEFAULT_I18N = createI18n('en');

/** The color a job's state is told in. */
export type JobTone = 'running' | 'preparing' | 'waiting' | 'done' | 'error';

/** The groups the queue's summary counts. */
export type Tally = 'running' | 'waiting' | 'done' | 'failed' | 'other';

const TALLY: Record<JobStatus, Tally> = {
  running: 'running',
  queued: 'waiting',
  completed: 'done',
  failed: 'failed',
  cancelled: 'other',
};

export function tallyOf(job: JobState): Tally {
  return TALLY[job.status];
}

/** Still to be done: waiting or on the GPU. */
export function isOpen(status: JobStatus): boolean {
  return status === 'queued' || status === 'running';
}

/** Gone through the queue for good: done or called off. */
export function isFinished(status: JobStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}

const TONE: Record<JobStatus, JobTone> = {
  running: 'running',
  queued: 'waiting',
  completed: 'done',
  failed: 'error',
  cancelled: 'waiting',
};

/** Getting a model ready for this card is its own state: it is slow once and never again. */
export function toneOf(job: JobState): JobTone {
  return job.status === 'running' && job.stage === 'engine' ? 'preparing' : TONE[job.status];
}

/** How long a job has run, in seconds; null before it started. */
export function secondsRun(job: JobState, now = Date.now()): number | null {
  return job.startedAt === null
    ? null
    : Math.max(0, ((job.finishedAt ?? now) - job.startedAt) / 1000);
}

function runningLabel(job: JobState, mode: QueueMode, i18n: I18nInstance): string {
  if (mode === 'paused') {
    return i18n.t('queue:state.paused');
  }

  if (job.stage === 'engine') {
    return i18n.t('queue:state.preparing');
  }

  return job.stage === 'mux' ? i18n.t('queue:state.muxing') : i18n.t('queue:state.running');
}

/** Where a job stands, in one or two words. */
export function stateLabel(
  job: JobState,
  mode: QueueMode,
  i18n: I18nInstance = DEFAULT_I18N,
): string {
  return job.status === 'running'
    ? runningLabel(job, mode, i18n)
    : i18n.t(`queue:state.${job.status}`);
}

function joined(parts: readonly (string | null)[]): string {
  return parts.filter((part): part is string => part !== null).join(' · ');
}

function runningMeta(job: JobState, i18n: I18nInstance, locale: Locale): string {
  if (job.stage === 'engine') {
    return i18n.t('queue:meta.once', { percent: formatPercent(job.progress, locale) });
  }

  return joined([
    job.fps === null ? null : i18n.t('queue:meta.rate', { rate: formatSpeed(job.fps, locale) }),
    job.etaSeconds === null || job.etaSeconds <= 0
      ? null
      : i18n.t('queue:meta.left', { time: formatDuration(job.etaSeconds) }),
  ]);
}

/** The figures beside a job's state: speed and time left, how long it took, where it failed. */
export function metaLine(
  job: JobState,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string {
  const run = secondsRun(job);

  switch (job.status) {
    case 'running':
      return runningMeta(job, i18n, locale);
    case 'queued':
      return i18n.t('queue:meta.steps', { count: job.spec.steps.length });
    case 'completed':
      return joined([
        run === null ? null : formatDuration(run),
        job.outputBytes === null ? null : formatSize(job.outputBytes, locale),
      ]);
    case 'failed':
      return run === null ? '' : i18n.t('queue:meta.failedAt', { time: formatDuration(run) });
    default:
      return '';
  }
}

/** How full a job's bar is: a finished one is full whatever its last tick said. */
export function fillOf(job: JobState): number {
  return job.status === 'completed' ? 1 : job.progress;
}
