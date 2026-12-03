import { useMessages } from '@i18n';
import { Menu } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { selectSettings, settingsStore } from '../../../shell/settings-store';
import { availableKinds, KINDS, newStep } from '../lib/steps';
import { selectAddStep } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainBadge } from './ChainBadge';

/** Adds an enhancement at the end of the chain, already set up with sensible settings. */
export function AddStep() {
  const { t } = useMessages('workspace');
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const add = useStore(workspaceStore, selectAddStep);

  // Every enhancement runs a model: nothing can be added until the catalog says which models exist.
  const options = useMemo(
    () =>
      availableKinds(catalog).map((kind) => ({
        value: kind,
        label: t(`step.name.${kind}`),
        hint: t(`step.whatItDoes.${kind}`),
      })),
    [catalog, t],
  );

  const onSelect = (kind: string) => {
    const chosen = KINDS.find((candidate) => candidate === kind);

    if (chosen !== undefined) {
      add(newStep(chosen, catalog, settings));
    }
  };

  return (
    <div data-part="add-step" className="chain-node flex h-control-sm items-center">
      <ChainBadge />
      <Menu
        label={t('chain.add')}
        options={options}
        onSelect={onSelect}
        disabled={options.length === 0}
      />
    </div>
  );
}
