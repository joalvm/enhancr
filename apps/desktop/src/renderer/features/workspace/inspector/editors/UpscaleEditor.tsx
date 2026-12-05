import { OUTPUT_SIZES, type UpscaleStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, Select } from '@ui';
import { useStore } from 'zustand';
import { modelFor } from '../../../../shell/job-summary';
import { modelName } from '../../../../shell/model-label';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { memberOf } from '../../lib/options';
import { sizeOptions } from '../../lib/output-size';
import { upscaleEffect } from '../../lib/summary';
import { useStep } from '../hooks/use-step';
import { useStepFacts } from '../hooks/use-step-facts';
import { UpscaleAdvanced } from './UpscaleAdvanced';

type UpscaleChange = Partial<Omit<UpscaleStep, 'id' | 'kind'>>;

/** The uses whose models come with a sentence of their own about when to pick them. */
const HINTED = ['liveAction', 'animation'] as const;

/** What the trigger says for a step saved without a size: it goes by its model. */
const BY_MODEL = '';

/** What size the picture ends at; which model gets it there, and whether it works in tiles, sit under Advanced. */
export function UpscaleEditor() {
  const { t, i18n } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { step, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);
  const { before } = useStepFacts();

  if (step.kind !== 'upscale') {
    return null;
  }

  const model = modelFor(step, catalog);
  const use = model?.use ?? null;
  const hint = HINTED.find((kind) => kind === use) ?? 'other';
  const set = (change: UpscaleChange) =>
    update((current) => (current.kind === 'upscale' ? { ...current, ...change } : current));
  const setSize = (value: string) => {
    const size = memberOf(OUTPUT_SIZES, value);

    if (size !== undefined) {
      set({ size });
    }
  };

  return (
    <>
      <Field label={t('upscale.size')}>
        <Select
          label={t('upscale.size')}
          options={sizeOptions(before, step.size, i18n)}
          value={step.size === undefined ? BY_MODEL : String(step.size)}
          placeholder={t('upscale.sizeUnset')}
          onChange={setSize}
        />
      </Field>
      <Advanced
        label={tc('advanced')}
        {...(model === undefined ? {} : { summary: modelName(model, i18n) })}
      >
        <Field label={t('upscale.model')}>
          <Select
            label={t('upscale.model')}
            options={modelOptions(
              catalog,
              'upscale',
              step.model,
              (option) => upscaleEffect(step, before, option, i18n),
              i18n,
            )}
            value={step.model}
            onChange={(id) => set({ model: id })}
          />
        </Field>
        <p className="text-xs leading-snug text-muted">{t(`upscale.useHint.${hint}`)}</p>
        <UpscaleAdvanced />
      </Advanced>
    </>
  );
}
