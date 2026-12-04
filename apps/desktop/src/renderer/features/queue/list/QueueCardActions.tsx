import type { JobState, QueueMode } from '@contracts';
import { useMessages } from '@i18n';
import { Button, Menu } from '@ui';
import { useMemo } from 'react';
import { useJobAction } from '../hooks/use-job-action';
import { actionsOf, moreOf } from '../lib/actions';

type QueueCardActionsProps = {
  job: JobState;
  mode: QueueMode;
};

/** The one thing most worth doing to the job now, and the rest behind "⋯". */
export function QueueCardActions({ job, mode }: QueueCardActionsProps) {
  const { t } = useMessages('queue');
  const act = useJobAction();
  const { row } = actionsOf(job, mode);
  const more = useMemo(
    () => moreOf(job).map((action) => ({ value: action, label: t(`action.${action}`) })),
    [job, t],
  );

  return (
    <div
      data-part="queue-card-actions"
      className="flex w-42.5 shrink-0 items-center justify-end gap-1"
    >
      <Button variant="ghost" onClick={() => act(row, job)}>
        {t(`action.${row}`)}
      </Button>
      <Menu
        look="more"
        label={t('more')}
        options={more}
        onSelect={(value) => {
          const action = moreOf(job).find((candidate) => candidate === value);

          if (action !== undefined) {
            act(action, job);
          }
        }}
      />
    </div>
  );
}
