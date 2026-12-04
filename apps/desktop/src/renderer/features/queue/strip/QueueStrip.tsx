import { useMessages } from '@i18n';
import { Button, CountBadge } from '@ui';
import { ChevronUp } from 'lucide-react';
import { useStore } from 'zustand';
import { selectOpenCount } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueStripJob } from './QueueStripJob';
import { QueueToggle } from './QueueToggle';

/** The queue in one strip under the video: how much is left, what is running, and the way to all of it. */
export function QueueStrip() {
  const { t } = useMessages('queue');
  const count = useStore(queueStore, selectOpenCount);

  return (
    <footer
      data-part="queue-strip"
      className="hairline-t flex h-queuebar shrink-0 items-center gap-3 bg-surface px-3"
    >
      <Button variant="ghost" title={t('open')} onClick={() => queueStore.getState().setOpen(true)}>
        <ChevronUp aria-hidden="true" size={14} strokeWidth={2} />
        <span className="text-primary">{t('title')}</span>
        <CountBadge count={count} />
      </Button>
      <span aria-hidden="true" className="h-6 w-px shrink-0 bg-divider" />
      <QueueStripJob />
      <QueueToggle look="ghost" />
    </footer>
  );
}
