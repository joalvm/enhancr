import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { statusView } from '../lib/status';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_STATUS, type CellProps } from './cells';

/** Where the job stands: the stage while it runs, the outcome once it has one. */
export function StatusCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const status = statusView(job);

  return <span className={cn(CELL_STATUS, 'truncate text-xs', status.text)}>{status.label}</span>;
}
