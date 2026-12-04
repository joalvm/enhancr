import { useMessages } from '@i18n';
import { Advanced, Field, Segmented, Select } from '@ui';
import { useStore } from 'zustand';
import { modelFor } from '../../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions, SCALES, scaledModel } from '../../lib/models';
import { upscaleEffect } from '../../lib/summary';
import { useStep } from '../hooks/use-step';
import { useStepFacts } from '../hooks/use-step-facts';
import { UpscaleAdvanced } from './UpscaleAdvanced';

/** The uses whose models come with a sentence of their own about when to pick them. */
const HINTED = ['liveAction', 'animation'] as const;

/** Which model makes the picture bigger, and by how much; tiling is folded away under Advanced. */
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
  const setModel = (id: string) =>
    update((current) => (current.kind === 'upscale' ? { ...current, model: id } : current));
  const scales = SCALES.map((scale) => {
    const found = scaledModel(catalog, use, scale) !== undefined;

    return {
      value: String(scale),
      label: `${String(scale)}×`,
      disabled: !found,
      ...(found ? {} : { hint: t('upscale.noScale', { scale }) }),
    };
  });

  return (
    <>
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
          onChange={setModel}
        />
      </Field>
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-xs text-secondary">{t('upscale.scale')}</span>
        <Segmented
          label={t('upscale.scale')}
          options={scales}
          value={String(model?.scale ?? '')}
          onChange={(value) => {
            const next = scaledModel(catalog, use, Number(value));

            if (next !== undefined) {
              setModel(next.id);
            }
          }}
        />
      </div>
      <p className="text-xs leading-snug text-muted">{t(`upscale.useHint.${hint}`)}</p>
      <Advanced
        label={tc('advanced')}
        summary={t('upscale.tiledSummary', {
          state: step.tiling ? t('upscale.yes') : t('upscale.no'),
        })}
      >
        <UpscaleAdvanced />
      </Advanced>
    </>
  );
}
