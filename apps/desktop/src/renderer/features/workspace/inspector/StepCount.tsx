import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { selectStepCount } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** How many enhancements the chain holds, as a quiet count by its title — none worth counting says nothing. */
export function StepCount() {
  const { t } = useMessages('workspace');
  const count = useStore(workspaceStore, selectStepCount);

  if (count === 0) {
    return null;
  }

  return <span className="text-xs text-muted tabular-nums">{t('chain.count', { count })}</span>;
}
