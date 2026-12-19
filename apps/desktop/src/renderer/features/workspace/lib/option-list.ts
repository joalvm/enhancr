import {
  type AppSettings,
  type JobStep,
  type ModelInfo,
  OPTION_ORDER,
  type OptionKind,
} from '@contracts';
import type { Facts } from './facts';
import { type OptionStep, prospectOf } from './steps';

/** What turning an option on needs to build its starting step. */
export type OptionSeed = {
  catalog: readonly ModelInfo[] | null;
  settings: AppSettings;
  /** The clip going into the option, for the values that follow from it. */
  before: Facts;
};

/** Whether a step kind is one of the eight options the list shows. */
export function isOptionKind(kind: JobStep['kind']): kind is OptionKind {
  return OPTION_ORDER.some((option) => option === kind);
}

/** The option of one kind in the list; nothing while it is off. */
export function optionOf<K extends OptionKind>(
  steps: readonly JobStep[],
  kind: K,
): OptionStep<K> | undefined {
  return steps.find((step): step is OptionStep<K> => step.kind === kind);
}

/** The option steps of a list in the order the video goes through them; a step of another kind is left out. */
export function optionsInOrder(steps: readonly JobStep[]): JobStep[] {
  return OPTION_ORDER.flatMap((kind) => steps.filter((step) => step.kind === kind));
}

/**
 * Where an option sits in a list that is in order: at its step while it is on,
 * and ahead of the first option that follows it while it is off — so the clip
 * coming into it is known before it is turned on.
 */
export function slotOf(steps: readonly JobStep[], kind: OptionKind): number {
  const rank = OPTION_ORDER.indexOf(kind);
  const next = steps.findIndex(
    (step) => isOptionKind(step.kind) && OPTION_ORDER.indexOf(step.kind) >= rank,
  );

  return next === -1 ? steps.length : next;
}

/** The list with the option placed in its slot, or taken out for null. */
export function placeOption<K extends OptionKind>(
  steps: readonly JobStep[],
  kind: K,
  step: OptionStep<K> | null,
): JobStep[] {
  const rest = steps.filter((entry) => entry.kind !== kind);

  return step === null ? optionsInOrder(rest) : optionsInOrder([...rest, step]);
}

/**
 * The list with the option switched on — built with its starting values and
 * put in order — or off, taken out. The same list comes back when there is
 * nothing to change, and a kind without a model to run never turns on.
 */
export function toggleOption<K extends OptionKind>(
  steps: readonly JobStep[],
  kind: K,
  on: boolean,
  seed: OptionSeed,
): readonly JobStep[] {
  const switchingOff = !on && optionOf(steps, kind) !== undefined;

  if (switchingOff) {
    return placeOption(steps, kind, null);
  }

  if (on && optionOf(steps, kind) === undefined) {
    const step = prospectOf(kind, seed.catalog, seed.settings, seed.before);

    return step === undefined ? steps : placeOption(steps, kind, step);
  }

  return steps;
}

/** The same list with the option's step changed; untouched while the option is off. */
export function patchOption<K extends OptionKind>(
  steps: readonly JobStep[],
  kind: K,
  change: (step: OptionStep<K>) => OptionStep<K>,
): readonly JobStep[] {
  const step = optionOf(steps, kind);

  return step === undefined ? steps : placeOption(steps, kind, change(step));
}
