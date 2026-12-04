import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { selectMode, selectTally } from '../queue-selectors';
import { queueStore } from '../queue-store';

const selectRunning = selectTally('running');
const selectWaiting = selectTally('waiting');
const selectDone = selectTally('done');
const selectFailed = selectTally('failed');

/** The queue counted in one line: `1 procesando · 2 en espera · 1 terminado · 1 con error`. */
export function QueueSummary() {
  const { t } = useMessages('queue');
  const mode = useStore(queueStore, selectMode);
  const running = useStore(queueStore, selectRunning);
  const waiting = useStore(queueStore, selectWaiting);
  const done = useStore(queueStore, selectDone);
  const failed = useStore(queueStore, selectFailed);

  const parts = [
    running === 0
      ? null
      : t(mode === 'paused' ? 'summary.paused' : 'summary.running', { count: running }),
    waiting === 0 ? null : t('summary.waiting', { count: waiting }),
    done === 0 ? null : t('summary.done', { count: done }),
    failed === 0 ? null : t('summary.failed', { count: failed }),
  ].filter((part) => part !== null);

  return (
    <p data-part="queue-summary" className="min-w-0 flex-1 truncate text-xs text-muted">
      {parts.length === 0 ? t('summary.none') : parts.join(' · ')}
    </p>
  );
}
