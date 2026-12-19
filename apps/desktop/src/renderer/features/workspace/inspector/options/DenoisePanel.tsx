import type { DenoiseStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput, Select } from '@ui';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { useOption } from '../hooks/use-option';
import { StrengthSlider } from './StrengthSlider';

type DenoiseChange = Partial<Omit<DenoiseStep, 'id' | 'kind'>>;

/** How hard the denoiser works, the one thing a person tunes; which model runs, under Advanced. */
export function DenoisePanel() {
  const { t, i18n } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('denoise');
  const catalog = useStore(modelsStore, selectCatalog);

  if (step === undefined) {
    return null;
  }

  const change = (next: DenoiseChange) => set((current) => ({ ...current, ...next }));

  return (
    <>
      <StrengthSlider
        label={tc('strength')}
        setting="denoise"
        value={step.sigma}
        disabled={!on}
        onChange={(sigma) => change({ sigma })}
      />
      <Advanced label={tc('advanced')}>
        <Field label={t('option.denoise.model')} hint={t('option.denoise.modelHint')}>
          <Select
            label={t('option.denoise.model')}
            options={modelOptions(catalog, 'restore', step.model, undefined, i18n)}
            value={step.model}
            disabled={!on}
            onChange={(model) => change({ model })}
          />
        </Field>
        <Field label={t('option.denoise.level')} hint={t('option.denoise.levelHint')}>
          <NumberInput
            label={t('option.denoise.level')}
            value={step.sigma}
            range={{ min: 1, max: 100 }}
            disabled={!on}
            onChange={(sigma) => change({ sigma })}
          />
        </Field>
      </Advanced>
    </>
  );
}
