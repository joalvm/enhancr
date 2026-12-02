import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { Meter } from '../../components/ui/Meter';
import { progressCaption, statusView } from '../lib/status';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_PROGRESS, type CellProps } from './cells';

/** How far the job has come, as a gauge with the numbers under it. */
export function ProgressCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const { tone } = statusView(job);

  return (
    <div className={cn(CELL_PROGRESS, 'flex flex-col gap-1')}>
      <Meter value={job.status === 'completed' ? 1 : job.progress} tone={tone} />
      <span className="truncate text-xs text-muted tabular-nums">{progressCaption(job)}</span>
    </div>
  );
}
