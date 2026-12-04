import { formatFrameRate, useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_RATE, type CellProps } from './cells';

/** Frames per second while it renders; nothing before or after. */
export function RateCell({ id }: CellProps) {
  const { t, locale } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));

  if (job === undefined) {
    return null;
  }

  return (
    <span className={cn(CELL_RATE, 'truncate font-mono text-xs text-muted tabular-nums')}>
      {job.status === 'running' && job.fps !== null
        ? t('fps', { rate: formatFrameRate(job.fps, locale) })
        : '—'}
    </span>
  );
}
