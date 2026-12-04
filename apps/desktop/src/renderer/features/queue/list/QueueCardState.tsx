import type { JobState, QueueMode } from '@contracts';
import { useMessages } from '@i18n';
import { Meter, StatusPill } from '@ui';
import { fillOf, metaLine, stateLabel, toneOf } from '../lib/status';
import { METER_TONE } from '../lib/tone';

type QueueCardStateProps = {
  job: JobState;
  mode: QueueMode;
};

/** Where a job stands: its state as a pill, its figures beside it, its bar underneath. */
export function QueueCardState({ job, mode }: QueueCardStateProps) {
  const { locale, i18n } = useMessages('queue');
  const paused = job.status === 'running' && mode === 'paused';
  const tone = paused ? 'waiting' : toneOf(job);

  return (
    <div data-part="queue-card-state" className="flex w-60 shrink-0 flex-col gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <StatusPill tone={tone}>{stateLabel(job, mode, i18n)}</StatusPill>
        <span className="min-w-0 truncate font-mono text-2xs text-muted tabular-nums">
          {metaLine(job, i18n, locale)}
        </span>
      </div>
      <Meter value={fillOf(job)} tone={METER_TONE[tone]} weight="bar" />
    </div>
  );
}
