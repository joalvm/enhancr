import { useStore } from 'zustand';
import { selectQueueOpen } from '../queue-selectors';
import { queueStore } from '../queue-store';

/** Whether the queue fills the window in place of the editor. */
export function useQueueOpen(): boolean {
  return useStore(queueStore, selectQueueOpen);
}
