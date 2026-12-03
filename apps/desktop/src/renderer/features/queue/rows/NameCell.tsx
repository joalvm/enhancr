import { useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { basename } from '../../../media/format';
import { jobSummary } from '../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { selectJobFor } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_NAME, type CellProps } from './cells';

/** The video and what is done to it — or, for a failed job, why it failed, where the eye already is. */
export function NameCell({ id }: CellProps) {
  const { i18n } = useMessages('workspace');
  const { t: tErrors } = useMessages('errors');
  const job = useStore(queueStore, selectJobFor(id));
  const catalog = useStore(modelsStore, selectCatalog);

  if (job === undefined) {
    return null;
  }

  let failure: string | null = null;
  if (job.status === 'failed') {
    failure = job.errorCode === null ? (job.error ?? tErrors('unknown')) : tErrors(job.errorCode);
  }
  const detail = failure ?? jobSummary(job.spec, catalog, i18n);
  const tooltip = failure !== null ? (job.error ?? failure) : detail;

  return (
    <div className={cn(CELL_NAME, 'min-w-0')}>
      <p title={job.spec.inputPath} className="truncate text-sm text-primary">
        {basename(job.spec.inputPath)}
      </p>
      <p
        title={tooltip ?? undefined}
        className={cn('truncate text-xs', failure === null ? 'text-muted' : 'text-danger')}
      >
        {detail}
      </p>
    </div>
  );
}
