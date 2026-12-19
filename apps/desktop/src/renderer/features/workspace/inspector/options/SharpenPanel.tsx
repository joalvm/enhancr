import type { SharpenStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput } from '@ui';
import { useOption } from '../hooks/use-option';
import { StrengthSlider } from './StrengthSlider';

type SharpenChange = Partial<Omit<SharpenStep, 'id' | 'kind'>>;

/** How much edges and details are crisper, the one thing a person tunes. */
export function SharpenPanel() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('sharpen');

  if (step === undefined) {
    return null;
  }

  const change = (next: SharpenChange) => set((current) => ({ ...current, ...next }));

  return (
    <>
      <StrengthSlider
        label={tc('strength')}
        setting="sharpen"
        value={step.strength}
        disabled={!on}
        onChange={(strength) => change({ strength })}
      />
      <Advanced label={tc('advanced')}>
        <Field label={t('option.strength')}>
          <NumberInput
            label={t('option.strength')}
            value={step.strength}
            range={{ min: 0, max: 1, step: 0.05 }}
            disabled={!on}
            onChange={(strength) => change({ strength })}
          />
        </Field>
      </Advanced>
    </>
  );
}
