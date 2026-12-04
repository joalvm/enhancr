import { useMessages } from '@i18n';
import { CardButton, cn, Thumbnail } from '@ui';
import { memo } from 'react';
import { useStore } from 'zustand';
import { basename, mediaUrl } from '../../../media/format';
import type { DragProps } from '../../../shell/hooks/use-reorder';
import { recipeOf } from '../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { selectJobFor, selectMode, selectShown } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueCardActions } from './QueueCardActions';
import { QueueCardState } from './QueueCardState';

type QueueCardProps = {
  id: string;
  drag: DragProps;
};

/** One job of the queue: pressed, its details open beside the list; dragged, it changes place. */
export const QueueCard = memo(function QueueCard({ id, drag }: QueueCardProps) {
  const { i18n } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));
  const mode = useStore(queueStore, selectMode);
  const selected = useStore(queueStore, selectShown) === id;
  const catalog = useStore(modelsStore, selectCatalog);

  if (job === undefined) {
    return null;
  }

  return (
    <div
      data-part="queue-card"
      data-selected={selected}
      data-job={id}
      {...drag}
      className={cn(
        'flex min-w-0 items-center gap-4 rounded-md border px-3 py-2.5',
        'transition-colors duration-100',
        selected ? 'border-hairline-selected bg-surface-raised' : 'border-transparent bg-surface',
        drag.draggable && 'cursor-grab',
      )}
    >
      <CardButton look="plain" onClick={() => queueStore.getState().select(id)}>
        <Thumbnail src={mediaUrl(job.spec.inputPath)} at={1} size="md" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span title={job.spec.inputPath} className="truncate text-sm text-primary">
            {basename(job.spec.inputPath)}
          </span>
          <span className="truncate text-xs text-muted">{recipeOf(job.spec, catalog, i18n)}</span>
        </span>
        <QueueCardState job={job} mode={mode} />
      </CardButton>
      <QueueCardActions job={job} mode={mode} />
    </div>
  );
});
