import { useMessages } from '@i18n';
import { Button } from '@ui';
import { useStore } from 'zustand';
import { selectFinishedCount } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueToggle } from '../strip/QueueToggle';
import { QueueSummary } from './QueueSummary';
import { WhenDoneSelect } from './WhenDoneSelect';

/** The queue's title, its count, and what is done to all of it at once. */
export function QueueHeader() {
  const { t } = useMessages('queue');
  const finished = useStore(queueStore, selectFinishedCount);

  return (
    <header
      data-part="queue-header"
      className="hairline-b flex h-viewhead shrink-0 items-center gap-3 px-5"
    >
      <h1 className="shrink-0 text-lg font-heading text-primary">{t('title')}</h1>
      <QueueSummary />
      <QueueToggle look="ghost" />
      <Button
        variant="ghost"
        onClick={() => queueStore.getState().clearFinished()}
        disabled={finished === 0}
      >
        {t('clearFinished')}
      </Button>
      <WhenDoneSelect />
    </header>
  );
}
