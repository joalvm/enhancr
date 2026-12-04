import type { JobState } from '@contracts';
import {
  formatFrameRate,
  formatInteger,
  formatPercent,
  type I18nInstance,
  type Locale,
  useMessages,
} from '@i18n';
import { Meter } from '@ui';
import { useStore } from 'zustand';
import { basename, formatEta } from '../../media/format';
import { statusView } from './lib/status';
import { selectActiveJob, selectJobCount } from './queue-selectors';
import { queueStore } from './queue-store';

type Fact = {
  /** Stable from tick to tick, so the line is not rebuilt every time a number moves. */
  key: string;
  text: string;
};

/** The frames done so far; null while the job does not know how many there are. */
function framesDone(job: JobState, i18n: I18nInstance, locale: Locale): string | null {
  const { currentFrame, totalFrames } = job;

  return currentFrame !== null && totalFrames !== null
    ? i18n.t('queue:frames', {
        frame: formatInteger(currentFrame, locale),
        total: formatInteger(totalFrames, locale),
      })
    : null;
}

/** The numbers of a running job; one it does not have yet is left out, because a dash says nothing. */
function factsOf(job: JobState, i18n: I18nInstance, locale: Locale): Fact[] {
  const facts = [
    { key: 'frames', text: framesDone(job, i18n, locale) },
    {
      key: 'rate',
      text:
        job.fps === null ? null : i18n.t('queue:fps', { rate: formatFrameRate(job.fps, locale) }),
    },
    { key: 'eta', text: job.etaSeconds === null ? null : formatEta(job.etaSeconds) },
  ];

  return facts.filter((fact): fact is Fact => fact.text !== null);
}

/**
 * What the graphics card is doing, read left to right: which video and at what
 * stage, a gauge wide enough to judge at a glance, then the numbers.
 */
export function QueueActive() {
  const { t, locale, i18n } = useMessages('queue');
  const job = useStore(queueStore, selectActiveJob);
  const count = useStore(queueStore, selectJobCount);

  if (job === null) {
    return (
      <div data-part="queue-active" className="flex min-w-0 flex-1">
        <span className="truncate text-xs text-muted">{count === 0 ? t('empty') : t('idle')}</span>
      </div>
    );
  }

  return (
    <div data-part="queue-active" className="flex min-w-0 flex-1 items-center gap-4">
      {/* Spoken when the job changes state: the line is the only place the queue says what is happening. */}
      <div aria-live="polite" className="flex w-48 min-w-0 shrink flex-col leading-tight">
        <span className="truncate text-xs text-primary">{basename(job.spec.inputPath)}</span>
        <span className="truncate text-2xs text-muted">{statusView(job, i18n).label}</span>
      </div>
      <div className="min-w-16 max-w-md flex-1">
        <Meter value={job.progress} tone="running" weight="bar" />
      </div>
      <span className="shrink-0 font-mono text-xs text-primary tabular-nums">
        {formatPercent(job.progress, locale)}
      </span>
      {factsOf(job, i18n, locale).map((fact) => (
        <span key={fact.key} className="shrink-0 font-mono text-xs text-muted tabular-nums">
          {fact.text}
        </span>
      ))}
    </div>
  );
}
