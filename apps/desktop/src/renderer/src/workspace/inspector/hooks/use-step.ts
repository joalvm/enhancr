import type { JobStep } from '@contracts';
import { useContext } from 'react';
import { useStore } from 'zustand';
import { selectStepFor } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { StepContext, type StepContextValue } from '../step-context';

/** The one step this part of the chain is about. */
export function useStep(): StepContextValue & { step: JobStep } {
  const context = useContext(StepContext);

  if (context === null) {
    throw new Error('This part only renders inside a step');
  }

  const step = useStore(workspaceStore, selectStepFor(context.id));

  if (step === undefined) {
    throw new Error('This step is no longer in the chain');
  }

  return { ...context, step };
}
