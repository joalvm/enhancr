import type { JobState, QueueMode } from '@contracts';
import { useMessages } from '@i18n';
import { Meter, PictureLabel, StatusPill, Thumbnail } from '@ui';
import { useStore } from 'zustand';
import { mediaUrl } from '../../../media/format';
import { headlineOf } from '../lib/details';
import { fillOf, stateLabel, toneOf } from '../lib/status';
import { METER_TONE } from '../lib/tone';
import { selectPlaceOf } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueDetailError } from './QueueDetailError';

type QueueDetailHeadProps = {
  job: JobState;
  mode: QueueMode;
};

function stillOf(job: JobState): { src: string; label: 'result' | 'original' | 'preparing' } {
  if (job.status === 'completed' && job.outputPath !== null) {
    return { src: mediaUrl(job.outputPath), label: 'result' };
  }

  return {
    src: mediaUrl(job.spec.inputPath),
    label: toneOf(job) === 'preparing' ? 'preparing' : 'original',
  };
}

/** A frame of the video, the one figure that says where the job stands, and its bar. */
export function QueueDetailHead({ job, mode }: QueueDetailHeadProps) {
  const { t, locale, i18n } = useMessages('queue');
  const place = useStore(queueStore, selectPlaceOf(job.spec.id));
  const still = stillOf(job);
  const paused = job.status === 'running' && mode === 'paused';
  const tone = paused ? 'waiting' : toneOf(job);

  return (
    <div data-part="queue-detail-head" className="flex flex-col gap-3">
      <div className="relative">
        <Thumbnail src={still.src} at={2} size="fill" />
        <PictureLabel side="start">{t(`thumb.${still.label}`)}</PictureLabel>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate font-mono text-2xl font-heading text-primary tabular-nums">
          {headlineOf(job, mode, { i18n, locale, catalog: null, place })}
        </span>
        <StatusPill tone={tone}>{stateLabel(job, mode, i18n)}</StatusPill>
      </div>
      <Meter value={fillOf(job)} tone={METER_TONE[tone]} weight="thick" />
      {job.status === 'failed' ? <QueueDetailError job={job} /> : null}
    </div>
  );
}
