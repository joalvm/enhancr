import type { GrainStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput } from '@ui';
import { useOption } from '../hooks/use-option';
import { StrengthSlider } from './StrengthSlider';

type GrainChange = Partial<Omit<GrainStep, 'id' | 'kind'>>;

/** How much film texture comes back, the one thing a person tunes; the pattern's seed, under Advanced. */
export function GrainPanel() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('grain');

  if (step === undefined) {
    return null;
  }

  const change = (next: GrainChange) => set((current) => ({ ...current, ...next }));

  return (
    <>
      <StrengthSlider
        label={tc('strength')}
        setting="grain"
        value={step.strength}
        disabled={!on}
        onChange={(strength) => change({ strength })}
      />
      <Advanced label={tc('advanced')}>
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          <Field label={t('option.strength')}>
            <NumberInput
              label={t('option.strength')}
              value={step.strength}
              range={{ min: 0, max: 20 }}
              disabled={!on}
              onChange={(strength) => change({ strength })}
            />
          </Field>
          <Field label={t('option.grain.seed')} hint={t('option.grain.seedHint')}>
            <NumberInput
              label={t('option.grain.seed')}
              value={step.seed}
              range={{ min: 0 }}
              disabled={!on}
              onChange={(seed) => change({ seed })}
            />
          </Field>
        </div>
      </Advanced>
    </>
  );
}
