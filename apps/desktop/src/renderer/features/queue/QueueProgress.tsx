import { formatPercent, useMessages } from '@i18n';
import { Meter, PillButton } from '@ui';
import { useStore } from 'zustand';
import {
  selectActiveJob,
  selectActivePlace,
  selectMode,
  selectOpenCount,
  selectQueueOpen,
} from './queue-selectors';
import { queueStore } from './queue-store';

/**
 * The running job, readable from anywhere in the window: how far the queue has
 * come and one click to it. With nothing running the title bar shows nothing for it.
 */
export function QueueProgress() {
  const { t, locale } = useMessages('queue');
  const job = useStore(queueStore, selectActiveJob);
  const place = useStore(queueStore, selectActivePlace);
  const total = useStore(queueStore, selectOpenCount);
  const mode = useStore(queueStore, selectMode);
  const open = useStore(queueStore, selectQueueOpen);

  if (job === null) {
    return null;
  }

  const label = t(mode === 'paused' ? 'pausedProgress' : 'progress', { index: place, total });

  return (
    <div data-part="queue-progress" className="shrink-0">
      <PillButton on={open} title={t('open')} onClick={() => queueStore.getState().setOpen(!open)}>
        <span className="w-9">
          <Meter value={job.progress} tone={mode === 'paused' ? 'idle' : 'running'} weight="bar" />
        </span>
        <span aria-live="polite" className="text-primary">
          {label}
        </span>
        <span className="font-mono tabular-nums">{formatPercent(job.progress, locale)}</span>
      </PillButton>
    </div>
  );
}
