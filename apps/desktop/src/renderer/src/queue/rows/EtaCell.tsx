import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { formatEta } from '../../media/format';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_ETA, type CellProps } from './cells';

/** How much is left while it renders; nothing before or after. */
export function EtaCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  return (
    <span className={cn(CELL_ETA, 'truncate text-xs text-muted tabular-nums')}>
      {job.status === 'running' ? formatEta(job.etaSeconds) : '—'}
    </span>
  );
}
