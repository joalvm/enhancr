import type { JobState } from '@contracts';
import { useMessages } from '@i18n';
import { Button } from '@ui';
import { queueStore } from '../queue-store';

type QueueDetailErrorProps = {
  job: JobState;
};

/** Whether tiles are the way out: memory ran out on an upscale that was not tiled. */
function canRetryInTiles(job: JobState): boolean {
  return (
    job.errorCode === 'gpu-memory' &&
    job.spec.steps.some((step) => step.kind === 'upscale' && !step.tiling)
  );
}

/** Why a job failed, in words a person can act on, with the raw detail on hover. */
export function QueueDetailError({ job }: QueueDetailErrorProps) {
  const { t } = useMessages('queue');
  const { t: te } = useMessages('errors');
  const said = job.errorCode === null ? (job.error ?? te('unknown')) : te(job.errorCode);

  return (
    <div data-part="queue-detail-error" className="flex flex-col gap-2.5">
      <p
        title={job.error ?? undefined}
        className="rounded-md bg-danger-soft px-3 py-2.5 text-xs leading-relaxed text-danger"
      >
        {said}
      </p>
      {canRetryInTiles(job) ? (
        <div>
          <Button
            variant="secondary"
            title={t('retryTiledHint')}
            onClick={() => queueStore.getState().retry(job.spec.id, true)}
          >
            {t('retryTiled')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
