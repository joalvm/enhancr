import { memo } from 'react';
import { useStore } from 'zustand';
import { selectSteps } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainEmpty } from './ChainEmpty';
import { StepEntry } from './StepEntry';

/** The steps in render order: what each one receives is what the one before hands on. */
export const StepList = memo(function StepList() {
  const steps = useStore(workspaceStore, selectSteps);

  if (steps.length === 0) {
    return <ChainEmpty />;
  }

  return steps.map((step, index) => <StepEntry key={step.id} id={step.id} index={index} />);
});
