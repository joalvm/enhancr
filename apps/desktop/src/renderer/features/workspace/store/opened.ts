import type { JobStep, OptionKind } from '@contracts';

/** The first option of a chain, so what it does is in sight at once. */
export function firstOpened(steps: readonly JobStep[]): OptionKind[] {
  const first = steps[0];

  return first === undefined ? [] : [first.kind];
}
