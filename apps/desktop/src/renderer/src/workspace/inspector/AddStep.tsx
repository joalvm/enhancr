import { useMemo } from 'react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Menu } from '../../components/ui/Menu';
import { modelsStore, selectCatalog } from '../../shell/models-store';
import { selectSettings, settingsStore } from '../../shell/settings-store';
import { availableKinds, KINDS, newStep } from '../lib/steps';
import { selectAddStep } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainBadge } from './ChainBadge';

/** Adds an enhancement at the end of the chain, already set up with sensible settings. */
export function AddStep() {
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const add = useStore(workspaceStore, selectAddStep);

  // Every enhancement runs a model: nothing can be added until the catalog says which models exist.
  const options = useMemo(
    () =>
      availableKinds(catalog).map((kind) => ({
        value: kind,
        label: msg.step.name[kind],
        hint: msg.step.whatItDoes[kind],
      })),
    [catalog],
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
        label={msg.chain.add}
        options={options}
        onSelect={onSelect}
        disabled={options.length === 0}
      />
    </div>
  );
}
