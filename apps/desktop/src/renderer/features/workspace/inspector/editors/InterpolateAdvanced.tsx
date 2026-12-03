import type { InterpolateStep } from '@contracts';
import { useMessages } from '@i18n';
import { Field, NumberInput, Select, SwitchField } from '@ui';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { useStep } from '../hooks/use-step';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** What an expert may want from smooth motion: which model draws the frames, and how surely a cut is told from movement. */
export function InterpolateAdvanced() {
  const { t, i18n } = useMessages('workspace');
  const { step, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);

  if (step.kind !== 'interpolate') {
    return null;
  }

  const set = (change: InterpolateChange) =>
    update((current) => (current.kind === 'interpolate' ? { ...current, ...change } : current));

  return (
    <div data-part="interpolate-advanced" className="flex flex-col gap-3">
      <Field label={t('interpolate.model')}>
        <Select
          label={t('interpolate.model')}
          options={modelOptions(catalog, 'interpolate', step.model, undefined, i18n)}
          value={step.model}
          onChange={(model) => set({ model })}
        />
      </Field>
      <SwitchField
        label={t('interpolate.sceneDetection')}
        hint={t('interpolate.sceneDetectionHint')}
        checked={step.sceneDetection}
        onChange={(sceneDetection) => set({ sceneDetection })}
      />
      {step.sceneDetection ? (
        <Field label={t('interpolate.sceneThreshold')}>
          <NumberInput
            label={t('interpolate.sceneThreshold')}
            value={step.sceneThreshold}
            range={{ min: 0.05, max: 1, step: 0.01 }}
            onChange={(sceneThreshold) => set({ sceneThreshold })}
          />
        </Field>
      ) : null}
    </div>
  );
}
