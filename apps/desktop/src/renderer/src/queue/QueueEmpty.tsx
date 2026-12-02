import { msg } from '../app/messages';

/** What the drawer says with nothing to list. */
export function QueueEmpty() {
  return (
    <div
      data-part="queue-empty"
      className="flex flex-1 flex-col items-center justify-center gap-0.5"
    >
      <p className="text-sm text-secondary">{msg.queue.empty}</p>
      <p className="text-xs text-muted">{msg.queue.emptyHint}</p>
    </div>
  );
}
