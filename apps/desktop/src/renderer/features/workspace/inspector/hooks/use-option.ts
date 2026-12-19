import type { JobStep, OptionKind } from '@contracts';
import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { selectSettings, settingsStore } from '../../../../shell/settings-store';
import { useStages } from '../../hooks/use-stages';
import { type Facts, NO_FACTS } from '../../lib/facts';
import { type OptionLimit, optionLimit } from '../../lib/option-limits';
import {
  type OptionSeed,
  optionOf,
  patchOption,
  slotOf,
  toggleOption,
} from '../../lib/option-list';
import { type OptionStep, prospectOf } from '../../lib/steps';
import { selectOption, selectSteps } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

export type UseOption<K extends OptionKind> = {
  /** Whether the option is in the chain. */
  on: boolean;
  /** The clip coming into the option: what the step before it hands on, or the video while none does. */
  before: Facts;
  /** Its step, or the one it will start from when turned on; nothing without a model to run it. */
  step: OptionStep<K> | undefined;
  /**
   * Why the option cannot be turned on for this video; null while it can be — and always while
   * it is on: the chain is the person's, and the foot still says at submit time when a step asks
   * for more than the clip coming into it allows.
   */
  limit: OptionLimit | null;
  /** Changes the option's step while it is on. */
  set: (change: (step: OptionStep<K>) => OptionStep<K>) => void;
  /** Puts the option in the chain, or takes it out. */
  toggle: (on: boolean) => void;
};

/**
 * The one option a row and its panel are about: its step — real or the one it
 * would start from, for the values an option that is off still shows — the
 * clip coming into it, and the two ways to change it.
 */
export function useOption<K extends OptionKind>(kind: K): UseOption<K> {
  const steps = useStore(workspaceStore, selectSteps);
  const stages = useStages();
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const step = useStore(workspaceStore, selectOption(kind));

  const before = stages[slotOf(steps, kind)] ?? NO_FACTS;
  const seed = useMemo<OptionSeed>(
    () => ({ catalog, settings, before }),
    [catalog, settings, before],
  );

  // A change that leaves the list as it was — an option off that stays off — is not the chain's.
  const commit = useCallback(
    (next: readonly JobStep[]) => {
      const store = workspaceStore.getState();

      if (next !== store.steps) {
        store.setOption(kind, optionOf(next, kind) ?? null);
      }
    },
    [kind],
  );

  const set = useCallback(
    (change: (step: OptionStep<K>) => OptionStep<K>) =>
      commit(patchOption(workspaceStore.getState().steps, kind, change)),
    [kind, commit],
  );

  const toggle = useCallback(
    (on: boolean) => commit(toggleOption(workspaceStore.getState().steps, kind, on, seed)),
    [kind, commit, seed],
  );

  return {
    on: step !== undefined,
    before,
    step: step ?? prospectOf(kind, catalog, settings, before),
    // An option that is on is never blocked: its limit is only asked of one that is off.
    limit: step === undefined ? optionLimit(kind, seed) : null,
    set,
    toggle,
  };
}
