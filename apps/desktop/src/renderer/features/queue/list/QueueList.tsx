import { useMessages } from '@i18n';
import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';
import { useReorder } from '../../../shell/hooks/use-reorder';
import { canMove } from '../lib/actions';
import { selectJobs } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueCard } from './QueueCard';

/** Every job in the order it will run; the waiting ones can be dragged into another. */
export function QueueList() {
  const { t } = useMessages('queue');
  const jobs = useStore(queueStore, selectJobs);
  const ids = useMemo(() => jobs.map((job) => job.spec.id), [jobs]);
  const movable = useCallback(
    (id: string) => {
      const job = jobs.find((entry) => entry.spec.id === id);
      return job !== undefined && canMove(job);
    },
    [jobs],
  );
  const { props } = useReorder({
    ids,
    movable,
    byHandle: false,
    onReorder: (order) => queueStore.getState().reorder(order),
  });

  if (jobs.length === 0) {
    return (
      <div
        data-part="queue-list"
        className="flex flex-1 flex-col items-center justify-center gap-1"
      >
        <p className="text-sm text-secondary">{t('listEmpty')}</p>
        <p className="text-xs text-muted">{t('listEmptyHint')}</p>
      </div>
    );
  }

  return (
    <div data-part="queue-list" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
      {ids.map((id) => (
        <QueueCard key={id} id={id} drag={props(id)} />
      ))}
    </div>
  );
}
