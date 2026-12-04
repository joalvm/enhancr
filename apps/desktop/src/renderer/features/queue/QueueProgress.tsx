import { formatPercent, useMessages } from '@i18n';
import { Button, Meter } from '@ui';
import { useStore } from 'zustand';
import { statusView } from './lib/status';
import { selectActiveJob, selectSetQueueOpen } from './queue-selectors';
import { queueStore } from './queue-store';

/**
 * The running job, readable from anywhere in the window: what it is doing and
 * how far along it is, and one click to the queue. With nothing running the
 * title bar shows nothing for it.
 */
export function QueueProgress() {
  const { t, locale, i18n } = useMessages('queue');
  const job = useStore(queueStore, selectActiveJob);
  const setOpen = useStore(queueStore, selectSetQueueOpen);

  if (job === null) {
    return null;
  }

  return (
    <div data-part="queue-progress" className="shrink-0">
      <Button variant="ghost" title={t('show')} onClick={() => setOpen(true)}>
        <span className="w-10">
          <Meter value={job.progress} tone="running" weight="bar" />
        </span>
        <span className="font-body">{statusView(job, i18n).label}</span>
        <span className="font-mono text-primary tabular-nums">
          {formatPercent(job.progress, locale)}
        </span>
      </Button>
    </div>
  );
}
