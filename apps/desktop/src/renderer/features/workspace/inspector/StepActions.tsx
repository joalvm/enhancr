import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useStore } from 'zustand';
import { selectMoveStep, selectRemoveStep, selectStepCount } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { useStep } from './hooks/use-step';

/** Move the enhancement up or down the chain, or take it out. Removing is always in sight; reordering shows on approach. */
export function StepActions() {
  const { t } = useMessages('workspace');
  const { id, index } = useStep();
  const count = useStore(workspaceStore, selectStepCount);
  const move = useStore(workspaceStore, selectMoveStep);
  const remove = useStore(workspaceStore, selectRemoveStep);

  return (
    <div data-part="step-actions" className="flex shrink-0 items-center">
      <div className="flex items-center opacity-0 transition-opacity duration-100 group-focus-within:opacity-100 group-hover:opacity-100">
        <IconButton label={t('chain.moveUp')} onClick={() => move(id, -1)} disabled={index === 0}>
          <ArrowUp size={13} strokeWidth={1.5} />
        </IconButton>
        <IconButton
          label={t('chain.moveDown')}
          onClick={() => move(id, 1)}
          disabled={index === count - 1}
        >
          <ArrowDown size={13} strokeWidth={1.5} />
        </IconButton>
      </div>
      <IconButton label={t('chain.remove')} onClick={() => remove(id)}>
        <X size={13} strokeWidth={1.5} />
      </IconButton>
    </div>
  );
}
