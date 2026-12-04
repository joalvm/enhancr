import { useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { formatTimestamp } from '../../../media/format';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_TIME, type CellProps } from './cells';

/** When the job was added to the queue. */
export function TimeCell({ id }: CellProps) {
  const { locale } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  const created = job.spec.createdAt;
  const fullTimestamp =
    Number.isFinite(created) && created > 0
      ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(created),
        )
      : undefined;

  return (
    <span
      className={cn(CELL_TIME, 'truncate font-mono text-xs text-muted tabular-nums')}
      title={fullTimestamp}
    >
      {formatTimestamp(created)}
    </span>
  );
}
