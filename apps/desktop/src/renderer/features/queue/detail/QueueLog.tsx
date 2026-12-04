import { useMessages } from '@i18n';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { selectLogsFor } from '../queue-selectors';
import { queueStore } from '../queue-store';

type QueueLogProps = {
  id: string;
};

/** What the pipeline said about one job, newest at the bottom and always in sight. */
export function QueueLog({ id }: QueueLogProps) {
  const { t } = useMessages('queue');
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
      className="max-h-56 overflow-y-auto rounded-md bg-canvas px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-secondary select-text"
    >
      {lines.length === 0 ? t('logEmpty') : lines.join('\n')}
    </pre>
  );
}
