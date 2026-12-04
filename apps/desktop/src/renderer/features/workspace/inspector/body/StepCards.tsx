import { useMemo } from 'react';
import { useStore } from 'zustand';
import { useReorder } from '../../../../shell/hooks/use-reorder';
import { selectSteps } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { StepCard } from '../step/StepCard';

function always(): boolean {
  return true;
}

/** The enhancements in the order the video goes through them; dragged by their grip to change it. */
export function StepCards() {
  const steps = useStore(workspaceStore, selectSteps);
  const ids = useMemo(() => steps.map((step) => step.id), [steps]);
  const { grab, props } = useReorder({
    ids,
    onReorder: (next) => workspaceStore.getState().order(next),
    movable: always,
    byHandle: true,
  });

  return ids.map((id, index) => (
    <StepCard key={id} id={id} index={index} drag={props(id)} onGrab={grab} />
  ));
}
