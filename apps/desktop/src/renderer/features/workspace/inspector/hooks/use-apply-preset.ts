import { useCallback, useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { selectSettings, settingsStore } from '../../../../shell/settings-store';
import { presetSteps } from '../../lib/presets';
import type { PresetId } from '../../workspace.slice';
import { selectFps } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

/** Which presets can be built with the models there are, and how to put one in place of the chain. */
export function useApplyPreset(): {
  ready: (preset: PresetId) => boolean;
  apply: (preset: PresetId) => void;
} {
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const fps = useStore(workspaceStore, selectFps);
  const input = useMemo(() => ({ catalog, settings, fps }), [catalog, settings, fps]);

  const ready = useCallback((preset: PresetId) => presetSteps(preset, input) !== null, [input]);

  const apply = useCallback(
    (preset: PresetId) => {
      const steps = presetSteps(preset, input);

      if (steps !== null) {
        workspaceStore.getState().applyPreset(preset, steps);
      }
    },
    [input],
  );

  return { ready, apply };
}
