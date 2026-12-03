import { useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { statusView } from '../lib/status';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_STATUS, type CellProps } from './cells';

/** Where the job stands: the stage while it runs, the outcome once it has one. */
export function StatusCell({ id }: CellProps) {
  const { i18n } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const status = statusView(job, i18n);

  return <span className={cn(CELL_STATUS, 'truncate text-xs', status.text)}>{status.label}</span>;
}
