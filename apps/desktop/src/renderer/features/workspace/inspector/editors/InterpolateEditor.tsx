import type { InterpolateStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Segmented, ToggleRow } from '@ui';
import { multiplierOf, smoothnessOptions } from '../../lib/options';
import { useStep } from '../hooks/use-step';
import { useStepFacts } from '../hooks/use-step-facts';
import { InterpolateAdvanced } from './InterpolateAdvanced';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** How many frames a second the video ends with, and whether scene cuts are kept clean. */
export function InterpolateEditor() {
  const { t, locale, i18n } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { step, update } = useStep();
  const { before } = useStepFacts();

  if (step.kind !== 'interpolate') {
    return null;
  }

  const set = (change: InterpolateChange) =>
    update((current) => (current.kind === 'interpolate' ? { ...current, ...change } : current));

  return (
    <>
      <span className="text-xs text-secondary">{t('interpolate.smoothness')}</span>
      <Segmented
        width="fill"
        label={t('interpolate.smoothness')}
        options={smoothnessOptions(before.fps, step.multiplier, i18n, locale)}
        value={String(step.multiplier)}
        onChange={(value) => set({ multiplier: multiplierOf(value) })}
      />
      <ToggleRow
        label={t('interpolate.sceneDetection')}
        hint={t('interpolate.sceneDetectionHint')}
        checked={step.sceneDetection}
        onToggle={(sceneDetection) => set({ sceneDetection })}
      />
      <Advanced label={tc('advanced')}>
        <InterpolateAdvanced />
      </Advanced>
    </>
  );
}
