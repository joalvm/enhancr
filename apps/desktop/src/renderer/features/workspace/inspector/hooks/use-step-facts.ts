import { useStages } from '../../hooks/use-stages';
import { type Facts, NO_FACTS } from '../../lib/stages';
import { useStep } from './use-step';

/** The clip as it comes into this step and as it leaves it. */
export function useStepFacts(): { before: Facts; after: Facts } {
  const { index } = useStep();
  const stages = useStages();

  return { before: stages[index] ?? NO_FACTS, after: stages[index + 1] ?? NO_FACTS };
}
