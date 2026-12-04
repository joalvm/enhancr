import { useMessages } from '@i18n';
import { Button } from '@ui';
import { Pause, Play } from 'lucide-react';
import { useStore } from 'zustand';
import { selectMode, selectTally } from '../queue-selectors';
import { queueStore } from '../queue-store';

type QueueToggleProps = {
  look: 'ghost' | 'secondary';
};

const selectWaiting = selectTally('waiting');

/** Pause, resume or start the queue — whichever makes sense now; nothing when it has nothing to do. */
export function QueueToggle({ look }: QueueToggleProps) {
  const { t } = useMessages('queue');
  const mode = useStore(queueStore, selectMode);
  const waiting = useStore(queueStore, selectWaiting);

  if (mode === 'idle' && waiting === 0) {
    return null;
  }

  const running = mode === 'running';
  let label = t('start');
  if (mode !== 'idle') {
    label = running ? t('pause') : t('resume');
  }

  return (
    <Button variant={look} onClick={() => queueStore.getState().setPaused(running)}>
      {running ? (
        <Pause aria-hidden="true" size={13} strokeWidth={2} />
      ) : (
        <Play aria-hidden="true" size={13} strokeWidth={2} />
      )}
      {label}
    </Button>
  );
}
