import { useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { QueueEmpty } from './QueueEmpty';
import { selectJobs } from './queue-selectors';
import { queueStore } from './queue-store';
import {
  CELL_ACTIONS,
  CELL_ETA,
  CELL_NAME,
  CELL_PROGRESS,
  CELL_RATE,
  CELL_STATUS,
  CELL_TIME,
  ROW,
} from './rows/cells';
import { QueueRow } from './rows/QueueRow';

/** Every job on a line: what it is, how it stands, how far, how fast, what can still be done to it. */
export function QueueTable() {
  const { t } = useMessages('queue');
  const jobs = useStore(queueStore, selectJobs);

  if (jobs.length === 0) {
    return <QueueEmpty />;
  }

  return (
    <div data-part="queue-table" className="flex min-h-0 flex-1 flex-col">
      <div className={cn(ROW, 'hairline-b h-9 shrink-0 bg-surface-raised text-xs text-muted')}>
        <span className={CELL_NAME}>{t('colName')}</span>
        <span className={CELL_TIME}>{t('colTime')}</span>
        <span className={CELL_STATUS}>{t('colStatus')}</span>
        <span className={CELL_PROGRESS}>{t('colProgress')}</span>
        <span className={CELL_RATE}>{t('colRate')}</span>
        <span className={CELL_ETA}>{t('colEta')}</span>
        <span aria-hidden="true" className={CELL_ACTIONS} />
      </div>
      <div data-part="queue-rows" className="min-h-0 flex-1 overflow-y-auto">
        {jobs.map((job) => (
          <QueueRow key={job.spec.id} id={job.spec.id} />
        ))}
      </div>
    </div>
  );
}
