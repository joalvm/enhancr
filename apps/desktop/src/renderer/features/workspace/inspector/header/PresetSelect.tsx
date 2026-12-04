import { useMessages } from '@i18n';
import { Select } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { PRESET_IDS } from '../../workspace.slice';
import { selectPreset } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { useApplyPreset } from '../hooks/use-apply-preset';

/** What the chain is shown as once it has been changed from its preset, or never came from one. */
const CUSTOM = 'custom';

/** The preset the chain came from; choosing another replaces the chain with it. */
export function PresetSelect() {
  const { t } = useMessages('workspace');
  const preset = useStore(workspaceStore, selectPreset);
  const { ready, apply } = useApplyPreset();
  const options = useMemo(
    () => [
      ...PRESET_IDS.map((id) => ({
        value: id,
        label: t(`preset.name.${id}`),
        disabled: !ready(id),
      })),
      { value: CUSTOM, label: t('preset.custom'), disabled: true },
    ],
    [ready, t],
  );

  return (
    <div data-part="preset-select" className="min-w-0">
      <Select
        look="compact"
        label={t('preset.label')}
        caption={t('preset.label')}
        options={options}
        value={preset ?? CUSTOM}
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
