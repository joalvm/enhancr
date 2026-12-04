import { useMessages } from '@i18n';
import { cn, Meter } from '@ui';
import { useStore } from 'zustand';
import { progressCaption, statusView } from '../lib/status';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_PROGRESS, type CellProps } from './cells';

/** How far the job has come, as a gauge with the numbers under it. */
export function ProgressCell({ id }: CellProps) {
  const { locale, i18n } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const { tone } = statusView(job, i18n);

  return (
    <div className={cn(CELL_PROGRESS, 'flex flex-col gap-1')}>
      <Meter value={job.status === 'completed' ? 1 : job.progress} tone={tone} />
      <span className="truncate font-mono text-xs text-muted tabular-nums">
        {progressCaption(job, i18n, locale)}
      </span>
    </div>
  );
}
