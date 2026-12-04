import { useMessages } from '@i18n';
import { DisclosureButton } from '@ui';
import { useStore } from 'zustand';
import { QueueActive } from './QueueActive';
import { selectJobCount, selectQueueOpen, selectSetQueueOpen } from './queue-selectors';
import { queueStore } from './queue-store';

/** The queue in one strip: how much is in it, and what is running right now. */
export function QueueBar() {
  const { t } = useMessages('queue');
  const expanded = useStore(queueStore, selectQueueOpen);
  const setOpen = useStore(queueStore, selectSetQueueOpen);
  const count = useStore(queueStore, selectJobCount);

  return (
    <div
      data-part="queue-bar"
      className="hairline-t flex h-queuebar shrink-0 items-center gap-3 bg-surface pr-3 pl-1.5"
    >
      <div className="shrink-0">
        <DisclosureButton expanded={expanded} onClick={() => setOpen(!expanded)}>
          <span className="text-primary">{t('title')}</span>
          <span className="text-xs text-muted tabular-nums">{t('count', { count })}</span>
        </DisclosureButton>
      </div>
      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-hairline-strong" />
      <QueueActive />
    </div>
  );
}
