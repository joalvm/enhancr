import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { formatSize } from '../../../../media/format';
import { activityStore, selectFramesPerSecond } from '../../../../shell/activity-store';
import { useStages } from '../../hooks/use-stages';
import { minutesEstimate, sizeEstimate } from '../../lib/estimate';
import { NO_FACTS } from '../../lib/stages';
import { selectOutput } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

/** About how long this machine takes and how big the file gets; each shows once it can be judged. */
export function OutputEstimate() {
  const { t, locale } = useMessages('workspace');
  const stages = useStages();
  const output = useStore(workspaceStore, selectOutput);
  const rate = useStore(activityStore, selectFramesPerSecond);
  const result = stages.at(-1) ?? NO_FACTS;
  const minutes = minutesEstimate(result, rate);
  const bytes = sizeEstimate(result, output);

  return (
    <span data-part="output-estimate" className="flex min-w-0 gap-3.5 text-xs text-muted">
      {minutes === null ? null : (
        <span className="whitespace-nowrap">
          {minutes < 1
            ? t('result.underMinute')
            : t('result.minutes', { count: Math.round(minutes) })}
        </span>
      )}
      {bytes === null ? null : (
        <span className="whitespace-nowrap">
          {t('result.size', { size: formatSize(bytes, locale) })}
        </span>
      )}
    </span>
  );
}
