import type { JobState, QueueMode } from '@contracts';
import { useMessages } from '@i18n';
import { Button } from '@ui';
import { useJobAction } from '../hooks/use-job-action';
import { actionsOf, longLabelKey } from '../lib/actions';

type QueueDetailActionsProps = {
  job: JobState;
  mode: QueueMode;
};

/** The two things most worth doing to the job now; the second is the one that commits. */
export function QueueDetailActions({ job, mode }: QueueDetailActionsProps) {
  const { t } = useMessages('queue');
  const act = useJobAction();
  const { first, second, danger } = actionsOf(job, mode);
  const cannotOpen = second === 'open' && job.outputPath === null;

  return (
    <footer data-part="queue-detail-actions" className="hairline-t flex shrink-0 gap-2.5 p-4">
      <div className="flex-1">
        <Button variant="secondary" size="lg" width="fill" onClick={() => act(first, job)}>
          {t(`action.${longLabelKey(first)}`)}
        </Button>
      </div>
      <div className="flex-1">
        <Button
          variant={danger ? 'danger' : 'primary'}
          size="lg"
          width="fill"
          disabled={cannotOpen}
          onClick={() => act(second, job)}
        >
          {t(`action.${longLabelKey(second)}`)}
        </Button>
      </div>
    </footer>
  );
}
