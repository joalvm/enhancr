import type { InterpolateStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput, Segmented, Select, ToggleRow } from '@ui';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { multiplierOf, smoothnessOptions } from '../../lib/options';
import { useOption } from '../hooks/use-option';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** How many frames a second the video ends with, and whether scene cuts are kept clean. */
export function InterpolatePanel() {
  const { t, locale, i18n } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, before, step, set } = useOption('interpolate');
  const catalog = useStore(modelsStore, selectCatalog);

  if (step === undefined) {
    return null;
  }

  const change = (next: InterpolateChange) => set((current) => ({ ...current, ...next }));

  return (
    <>
      <span className="text-xs text-secondary">{t('interpolate.smoothness')}</span>
      <Segmented
        width="fill"
        label={t('interpolate.smoothness')}
        options={smoothnessOptions(before.fps, step.multiplier, i18n, locale)}
        value={String(step.multiplier)}
        disabled={!on}
        onChange={(value) => change({ multiplier: multiplierOf(value) })}
      />
      <ToggleRow
        label={t('interpolate.sceneDetection')}
        hint={t('interpolate.sceneDetectionHint')}
        checked={step.sceneDetection}
        disabled={!on}
        onToggle={(sceneDetection) => change({ sceneDetection })}
      />
      <Advanced label={tc('advanced')}>
        <Field label={t('interpolate.model')}>
          <Select
            label={t('interpolate.model')}
            options={modelOptions(catalog, 'interpolate', step.model, undefined, i18n)}
            value={step.model}
            disabled={!on}
            onChange={(model) => change({ model })}
          />
        </Field>
        {step.sceneDetection ? (
          <Field label={t('interpolate.sceneThreshold')}>
            <NumberInput
              label={t('interpolate.sceneThreshold')}
              value={step.sceneThreshold}
              range={{ min: 0.05, max: 1, step: 0.01 }}
              disabled={!on}
              onChange={(sceneThreshold) => change({ sceneThreshold })}
            />
          </Field>
        ) : null}
      </Advanced>
    </>
  );
}
