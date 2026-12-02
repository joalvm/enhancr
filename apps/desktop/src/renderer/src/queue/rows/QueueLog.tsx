import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { selectLogsFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import type { CellProps } from './cells';

/** What the pipeline said about one job, newest at the bottom and always in sight. */
export function QueueLog({ id }: CellProps) {
  const lines = useStore(queueStore, selectLogsFor(id));
  const pane = useRef<HTMLPreElement>(null);

  // Keeps the newest line in sight: this only renders again when lines arrive, so every render follows them down.
  useEffect(() => {
    const element = pane.current;

    if (element !== null) {
      element.scrollTop = element.scrollHeight;
    }
  });

  return (
    <pre
      ref={pane}
      data-part="queue-log"
      className="bg-bg max-h-36 overflow-y-auto px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-secondary select-text"
    >
      {lines.length === 0 ? msg.queue.logEmpty : lines.join('\n')}
    </pre>
  );
}
