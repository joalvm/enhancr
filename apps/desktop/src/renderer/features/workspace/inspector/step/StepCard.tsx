import type { JobStep } from '@contracts';
import { cn } from '@ui';
import { memo, useMemo } from 'react';
import { useStore } from 'zustand';
import type { DragProps } from '../../../../shell/hooks/use-reorder';
import { selectIsOpen } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { StepContext } from '../step-context';
import { StepCardBody } from './StepCardBody';
import { StepCardHead } from './StepCardHead';

type StepCardProps = {
  id: string;
  /** Where the step stands in the chain; 0 is the first. */
  index: number;
  /** What the list's drag needs from the card. */
  drag: DragProps;
  /** The grip was pressed: the card may now be dragged. */
  onGrab: (id: string) => void;
};

/** One enhancement as a card: its line on top, its settings underneath while they are open. */
export const StepCard = memo(function StepCard({ id, index, drag, onGrab }: StepCardProps) {
  const open = useStore(workspaceStore, selectIsOpen(id));
  const context = useMemo(
    () => ({
      id,
      index,
      open,
      update: (change: (step: JobStep) => JobStep) => workspaceStore.getState().patch(id, change),
    }),
    [id, index, open],
  );

  return (
    <StepContext value={context}>
      <div
        data-part="step-card"
        data-open={open}
        {...drag}
        className={cn(
          'rounded-md border bg-surface-raised',
          open ? 'border-hairline-selected' : 'border-transparent',
        )}
      >
        <StepCardHead onGrab={() => onGrab(id)} />
        {open ? <StepCardBody /> : null}
      </div>
    </StepContext>
  );
});
