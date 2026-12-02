import { useStore } from 'zustand';
import { cn } from '../../components/ui/cn';
import { basename } from '../../media/format';
import { modelsStore, selectCatalog } from '../../shell/models-store';
import { jobSummary } from '../../workspace/lib/summary';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_NAME, type CellProps } from './cells';

/** The video and what is done to it — or, for a failed job, why it failed, where the eye already is. */
export function NameCell({ id }: CellProps) {
  const job = useStore(queueStore, selectJobFor(id));
  const catalog = useStore(modelsStore, selectCatalog);

  if (job === undefined) {
    return null;
  }

  const failure = job.status === 'failed' ? job.error : null;
  const detail = failure ?? jobSummary(job.spec, catalog);

  return (
    <div className={cn(CELL_NAME, 'min-w-0')}>
      <p title={job.spec.inputPath} className="truncate text-sm text-primary">
        {basename(job.spec.inputPath)}
      </p>
      <p
        title={detail ?? undefined}
        className={cn('truncate text-xs', failure === null ? 'text-muted' : 'text-danger')}
      >
        {detail}
      </p>
    </div>
  );
}
