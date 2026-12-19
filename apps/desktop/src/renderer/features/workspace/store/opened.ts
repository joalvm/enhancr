import type { JobStep, OptionKind } from '@contracts';
import { isOptionKind } from '../lib/option-list';

/** The first option of a chain, so what it does is in sight at once. */
export function firstOpened(steps: readonly JobStep[]): OptionKind[] {
  for (const step of steps) {
    if (isOptionKind(step.kind)) {
      return [step.kind];
    }
  }

  return [];
}
