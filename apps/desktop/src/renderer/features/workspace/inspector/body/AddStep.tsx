import type { JobStepKind } from '@contracts';
import { useMessages } from '@i18n';
import { Menu } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { selectSettings, settingsStore } from '../../../../shell/settings-store';
import { useStages } from '../../hooks/use-stages';
import { type Facts, NO_FACTS } from '../../lib/facts';
import { type RateLimit, rateLimit } from '../../lib/frame-rate';
import { type SizeLimit, sizeLimit } from '../../lib/output-size';
import { availableKinds, KINDS, newStep } from '../../lib/steps';
import { workspaceStore } from '../../workspace-store';

/** Why a kind of enhancement has nothing to offer the video on the stage; null while it can be added. */
function refusalOf(kind: JobStepKind, before: Facts): SizeLimit | RateLimit | null {
  if (kind === 'upscale') {
    return sizeLimit(before);
  }

  return kind === 'interpolate' ? rateLimit(before) : null;
}

/** Adds an enhancement at the end of the chain, already set up with sensible settings. */
export function AddStep() {
  const { t } = useMessages('workspace');
  const catalog = useStore(modelsStore, selectCatalog);
  const settings = useStore(settingsStore, selectSettings);
  const stages = useStages();

  // Every enhancement runs a model: nothing can be added until the catalog says which models exist.
  const kinds = useMemo(() => availableKinds(catalog), [catalog]);
  const options = useMemo(() => {
    const before = stages.at(-1) ?? NO_FACTS;

    return kinds.map((kind) => {
      const refused = refusalOf(kind, before);

      return {
        value: kind,
        label: t(`step.name.${kind}`),
        hint: t(refused === null ? `step.whatItDoes.${kind}` : `limit.${refused}`),
        disabled: refused !== null,
      };
    });
  }, [kinds, stages, t]);

  const onSelect = (kind: string) => {
    const chosen = KINDS.find((candidate) => candidate === kind);

    if (chosen !== undefined) {
      const before = stages.at(-1) ?? NO_FACTS;

      workspaceStore.getState().add(newStep(chosen, catalog, settings, before));
    }
  };

  return (
    <div data-part="add-step" className="flex">
      <Menu
        look="add"
        label={t('chain.add')}
        options={options}
        onSelect={onSelect}
        disabled={options.length === 0}
      />
    </div>
  );
}
