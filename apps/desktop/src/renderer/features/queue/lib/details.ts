import type { JobState, ModelInfo, QueueMode } from '@contracts';
import { formatInteger, formatPercent, formatSpeed, type I18nInstance, type Locale } from '@i18n';
import { formatDuration, formatSize, formatTimestamp } from '../../../media/format';
import { modelFor } from '../../../shell/job-summary';
import { secondsRun, toneOf } from './status';

type StatKey =
  | 'frames'
  | 'rate'
  | 'elapsed'
  | 'left'
  | 'model'
  | 'takes'
  | 'once'
  | 'after'
  | 'startsAlone'
  | 'steps'
  | 'format'
  | 'added'
  | 'place'
  | 'took'
  | 'size'
  | 'average'
  | 'progress'
  | 'reason';

export type Stat = { key: StatKey; label: string; value: string };

type Context = {
  i18n: I18nInstance;
  locale: Locale;
  catalog: readonly ModelInfo[] | null;
  /** Where a waiting job stands among those waiting, from 1; 0 for any other. */
  place: number;
};

const NONE = '—';

function stat(key: StatKey, value: string | null, ctx: Context): Stat {
  return { key, label: ctx.i18n.t(`queue:stats.${key}`), value: value ?? NONE };
}

function clock(seconds: number | null): string | null {
  return seconds === null ? null : formatDuration(seconds);
}

/** How the result is written: `MKV · H.265`. */
function formatOf(job: JobState, i18n: I18nInstance): string {
  const { container, videoCodec } = job.spec.output;

  return `${container.toUpperCase()} · ${i18n.t(`workspace:result.codecs.${videoCodec}`)}`;
}

function framesOf(job: JobState, ctx: Context): string | null {
  return job.currentFrame === null || job.totalFrames === null
    ? null
    : ctx.i18n.t('queue:frames', {
        frame: formatInteger(job.currentFrame, ctx.locale),
        total: formatInteger(job.totalFrames, ctx.locale),
      });
}

function running(job: JobState, ctx: Context): Stat[] {
  const left =
    job.etaSeconds === null || job.etaSeconds <= 0 ? null : `≈ ${formatDuration(job.etaSeconds)}`;

  return [
    stat('frames', framesOf(job, ctx), ctx),
    stat(
      'rate',
      job.fps === null ? null : ctx.i18n.t('queue:fps', { rate: formatSpeed(job.fps, ctx.locale) }),
      ctx,
    ),
    stat('elapsed', clock(secondsRun(job)), ctx),
    stat('left', left, ctx),
  ];
}

function preparing(job: JobState, ctx: Context): Stat[] {
  const step = job.spec.steps[0];
  const model = step === undefined ? undefined : modelFor(step, ctx.catalog);

  return [
    stat(
      'model',
      model?.name ?? (step !== undefined && 'model' in step ? (step.model ?? null) : null),
      ctx,
    ),
    stat('takes', ctx.i18n.t('queue:stats.once'), ctx),
    stat('after', ctx.i18n.t('queue:stats.startsAlone'), ctx),
    stat('elapsed', clock(secondsRun(job)), ctx),
  ];
}

function waiting(job: JobState, ctx: Context): Stat[] {
  return [
    stat('steps', String(job.spec.steps.length), ctx),
    stat('format', formatOf(job, ctx.i18n), ctx),
    stat('added', formatTimestamp(job.spec.createdAt), ctx),
    stat('place', ctx.place > 0 ? formatInteger(ctx.place, ctx.locale) : null, ctx),
  ];
}

function done(job: JobState, ctx: Context): Stat[] {
  const run = secondsRun(job);
  const average =
    run !== null && run > 0 && job.totalFrames !== null ? job.totalFrames / run : null;

  return [
    stat('took', clock(run), ctx),
    stat('size', job.outputBytes === null ? null : formatSize(job.outputBytes, ctx.locale), ctx),
    stat(
      'average',
      average === null ? null : ctx.i18n.t('queue:fps', { rate: formatSpeed(average, ctx.locale) }),
      ctx,
    ),
    stat('format', formatOf(job, ctx.i18n), ctx),
  ];
}

function stopped(job: JobState, ctx: Context): Stat[] {
  return [
    stat('progress', formatPercent(job.progress, ctx.locale), ctx),
    stat('elapsed', clock(secondsRun(job)), ctx),
    stat('steps', String(job.spec.steps.length), ctx),
    stat('format', formatOf(job, ctx.i18n), ctx),
  ];
}

/** Four figures that matter for a job as it stands now. */
export function statsOf(job: JobState, ctx: Context): Stat[] {
  switch (job.status) {
    case 'running':
      return toneOf(job) === 'preparing' ? preparing(job, ctx) : running(job, ctx);
    case 'queued':
      return waiting(job, ctx);
    case 'completed':
      return done(job, ctx);
    default:
      return stopped(job, ctx);
  }
}

/** The one big word or figure over a job's details. */
export function headlineOf(job: JobState, mode: QueueMode, ctx: Context): string {
  switch (job.status) {
    case 'running':
      return mode === 'paused'
        ? ctx.i18n.t('queue:state.paused')
        : formatPercent(job.progress, ctx.locale);
    case 'queued':
      return ctx.place === 1 ? ctx.i18n.t('queue:big.next') : ctx.i18n.t('queue:big.waiting');
    case 'completed':
      return ctx.i18n.t('queue:big.done');
    case 'failed':
      return ctx.i18n.t('queue:big.failed');
    default:
      return ctx.i18n.t('queue:big.cancelled');
  }
}
