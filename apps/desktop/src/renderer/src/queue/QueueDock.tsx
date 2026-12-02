import { useStore } from 'zustand';
import { QueueBar } from './QueueBar';
import { QueueDrawer } from './QueueDrawer';
import { selectQueueOpen } from './queue-selectors';
import { queueStore } from './queue-store';

/** The queue, docked under the viewer: one line about what is running, and the whole table on demand. */
export function QueueDock() {
  const expanded = useStore(queueStore, selectQueueOpen);

  return (
    <div data-part="queue-dock" className="flex min-h-0 shrink-0 flex-col">
      {expanded ? <QueueDrawer /> : null}
      <QueueBar />
    </div>
  );
}
