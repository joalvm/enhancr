import { useStore } from 'zustand';
import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { NO_FACTS } from '../../lib/stages';
import { upscaleEffect } from '../../lib/summary';
import { useChain } from '../hooks/use-chain';
import { useStep } from '../hooks/use-step';

/** Which model makes the picture bigger. Each one says in the menu what it does to this video. */
export function UpscaleEditor() {
  const { step, index, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);
  const { facts } = useChain();

  if (step.kind !== 'upscale') {
    return null;
  }

  const before = facts[index] ?? NO_FACTS;

  return (
    <Field label={msg.upscale.model} hint={msg.upscale.modelHint}>
      <Select
        label={msg.upscale.model}
        options={modelOptions(catalog, 'upscale', step.model, (model) =>
          upscaleEffect(step, before, model),
        )}
        value={step.model}
        onChange={(model) =>
          update((current) => (current.kind === 'upscale' ? { ...current, model } : current))
        }
      />
    </Field>
  );
}
