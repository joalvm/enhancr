import { useMessages } from '@i18n';
import { Field, Select } from '@ui';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { NO_FACTS } from '../../lib/stages';
import { upscaleEffect } from '../../lib/summary';
import { useChain } from '../hooks/use-chain';
import { useStep } from '../hooks/use-step';

/** Which model makes the picture bigger. Each one says in the menu what it does to this video. */
export function UpscaleEditor() {
  const { t, i18n } = useMessages('workspace');
  const { step, index, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);
  const { facts } = useChain();

  if (step.kind !== 'upscale') {
    return null;
  }

  const before = facts[index] ?? NO_FACTS;

  return (
    <Field label={t('upscale.model')} hint={t('upscale.modelHint')}>
      <Select
        label={t('upscale.model')}
        options={modelOptions(
          catalog,
          'upscale',
          step.model,
          (model) => upscaleEffect(step, before, model, i18n),
          i18n,
        )}
        value={step.model}
        onChange={(model) =>
          update((current) => (current.kind === 'upscale' ? { ...current, model } : current))
        }
      />
    </Field>
  );
}
