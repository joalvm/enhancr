import { useMessages } from '@i18n';
import { QueueDetail } from './detail/QueueDetail';
import { QueueHeader } from './list/QueueHeader';
import { QueueList } from './list/QueueList';

/** The whole queue in place of the editor: every job on the left, the chosen one on the right. */
export function QueueView() {
  const { t } = useMessages('queue');

  return (
    <main data-part="queue-view" className="flex min-h-0 min-w-0 flex-1">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-backdrop">
        <QueueHeader />
        <QueueList />
        <p className="shrink-0 px-5 pb-4 text-xs text-muted">{t('hint')}</p>
      </section>
      <QueueDetail />
    </main>
  );
}
