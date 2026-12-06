import { useMessages } from '@i18n';
import type { SelectOption } from '@ui';
import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { selectSettings, settingsStore } from '../../../../shell/settings-store';
import { type Facts, NO_FACTS, sourceFacts } from '../../lib/facts';
import { presetBlock, presetSteps } from '../../lib/presets';
import { PRESET_IDS, type PresetId } from '../../workspace.slice';
import { selectProbe } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

/** The presets as the list shows them, and how to load one in place of the chain. */
export function useApplyPreset(): {
  options: SelectOption[];
  apply: (preset: PresetId) => void;
} {
  const { t } = useMessages('workspace');
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const probe = useStore(workspaceStore, selectProbe);
  // The facts are worked out from the probe here: a selector that built them afresh on every
  // read would hand the store hook a different snapshot each time, and React a loop with no end.
  const facts = useMemo((): Facts => (probe === null ? NO_FACTS : sourceFacts(probe)), [probe]);
  const input = useMemo(() => ({ catalog, settings, facts }), [catalog, settings, facts]);

  const options = useMemo(
    () =>
      PRESET_IDS.map((id) => {
        const block = presetBlock(id, input);

        return {
          value: id,
          label: t(`preset.name.${id}`),
          hint: t(block === null ? `preset.about.${id}` : `limit.${block}`),
          disabled: block !== null,
        };
      }),
    [input, t],
  );

  const apply = useCallback(
    (preset: PresetId) => {
      const steps = presetSteps(preset, input);

      if (steps !== null) {
        workspaceStore.getState().applyPreset(preset, steps);
      }
    },
    [input],
  );

  return { options, apply };
}
