import type { JobState } from '@contracts';
import { useMessages } from '@i18n';

type QueueDetailErrorProps = {
  job: JobState;
};

/** Why a job failed, in words a person can act on, with the raw detail on hover. */
export function QueueDetailError({ job }: QueueDetailErrorProps) {
  const { t } = useMessages('errors');
  const said = job.errorCode === null ? (job.error ?? t('unknown')) : t(job.errorCode);

  return (
    <p
      title={job.error ?? undefined}
      className="rounded-md bg-danger-soft px-3 py-2.5 text-xs leading-relaxed text-danger"
    >
      {said}
    </p>
  );
}
