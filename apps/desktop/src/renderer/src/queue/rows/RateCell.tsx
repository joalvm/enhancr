import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { formatRate } from '../../media/format';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_RATE, type CellProps } from './cells';

/** Frames per second while it renders; nothing before or after. */
export function RateCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  return (
    <span className={cn(CELL_RATE, 'truncate text-xs text-muted tabular-nums')}>
      {job.status === 'running' && job.fps !== null ? `${formatRate(job.fps)} fps` : '—'}
    </span>
  );
}
