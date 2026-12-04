import { formatPercent, useMessages } from '@i18n';
import { Meter, Thumbnail } from '@ui';
import { useStore } from 'zustand';
import { basename, mediaUrl } from '../../../media/format';
import { recipeOf } from '../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { metaLine } from '../lib/status';
import { selectActiveJob, selectMode, selectTally } from '../queue-selectors';
import { queueStore } from '../queue-store';

const selectWaiting = selectTally('waiting');

/** The job on the GPU in one line — which video, what is done to it, how far and how fast. */
export function QueueStripJob() {
  const { t, locale, i18n } = useMessages('queue');
  const job = useStore(queueStore, selectActiveJob);
  const mode = useStore(queueStore, selectMode);
  const waiting = useStore(queueStore, selectWaiting);
  const catalog = useStore(modelsStore, selectCatalog);

  if (job === null) {
    return (
      <p data-part="queue-strip-job" className="min-w-0 flex-1 truncate text-xs text-muted">
        {waiting === 0 ? t('empty') : t('waiting', { count: waiting })}
      </p>
    );
  }

  return (
    <div data-part="queue-strip-job" className="flex min-w-0 flex-1 items-center gap-3">
      <Thumbnail src={mediaUrl(job.spec.inputPath)} at={1} size="xs" />
      <div className="flex w-56 min-w-0 shrink flex-col leading-tight">
        <span className="truncate text-xs text-primary">{basename(job.spec.inputPath)}</span>
        <span className="truncate text-2xs text-muted">{recipeOf(job.spec, catalog, i18n)}</span>
      </div>
      <span className="w-45 min-w-12 shrink">
        <Meter value={job.progress} tone={mode === 'paused' ? 'idle' : 'running'} weight="bar" />
      </span>
      <span className="shrink-0 font-mono text-xs text-secondary tabular-nums">
        {formatPercent(job.progress, locale)}
      </span>
      <span className="min-w-0 truncate font-mono text-2xs text-muted tabular-nums">
        {metaLine(job, i18n, locale)}
      </span>
    </div>
  );
}
