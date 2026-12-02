import type { JobStep } from '@contracts';
import { createContext } from 'react';

export type StepContextValue = {
  id: string;
  /** Where the step stands in the chain; 0 is the first. */
  index: number;
  /** Whether its settings are showing. */
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  update: (change: (step: JobStep) => JobStep) => void;
};

export const StepContext = createContext<StepContextValue | null>(null);
