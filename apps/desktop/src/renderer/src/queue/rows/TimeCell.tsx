import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { formatTimestamp } from '../../media/format';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_TIME, type CellProps } from './cells';

/** When the job was added to the queue. */
export function TimeCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const created = job.spec.createdAt;

  return (
    <span
      className={cn(CELL_TIME, 'truncate text-xs text-muted tabular-nums')}
      title={
        Number.isFinite(created) && created > 0 ? new Date(created).toLocaleString() : undefined
      }
    >
      {formatTimestamp(created)}
    </span>
  );
}
