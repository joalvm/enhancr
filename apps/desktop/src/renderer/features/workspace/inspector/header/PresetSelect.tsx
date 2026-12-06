import { useMessages } from '@i18n';
import { Select } from '@ui';
import { useStore } from 'zustand';
import { PRESET_IDS } from '../../workspace.slice';
import { selectPreset, selectStepCount } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { useApplyPreset } from '../hooks/use-apply-preset';

/** What the trigger shows while no preset is loaded: what it does — load one — or what the chain is. */
const NOTHING_LOADED = '';

/** The presets as one list: choosing one loads its enhancements into the chain below. */
export function PresetSelect() {
  const { t } = useMessages('workspace');
  const preset = useStore(workspaceStore, selectPreset);
  const count = useStore(workspaceStore, selectStepCount);
  const { options, apply } = useApplyPreset();

  return (
    <div data-part="preset-select" className="min-w-0">
      {/* Only the preset's name: with a word before it the header row does not fit the inspector. */}
      <Select
        look="compact"
        label={t('preset.label')}
        placeholder={count === 0 ? t('preset.load') : t('preset.custom')}
        options={options}
        value={preset ?? NOTHING_LOADED}
        onChange={(value) => {
          const chosen = PRESET_IDS.find((id) => id === value);

          if (chosen !== undefined) {
            apply(chosen);
          }
        }}
      />
    </div>
  );
}
