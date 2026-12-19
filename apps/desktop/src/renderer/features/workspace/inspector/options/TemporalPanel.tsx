import type { TemporalStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput } from '@ui';
import { useOption } from '../hooks/use-option';
import { BlockSizeField } from './BlockSizeField';

type TemporalChange = Partial<Omit<TemporalStep, 'id' | 'kind'>>;

/** What the flicker fix forgives as movement, and how big the blocks it compares are. */
export function TemporalPanel() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('temporal');

  if (step === undefined) {
    return null;
  }

  const change = (next: TemporalChange) => set((current) => ({ ...current, ...next }));

  return (
    <Advanced label={tc('advanced')}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        <Field
          label={t('option.temporal.motionThreshold')}
          hint={t('option.temporal.motionThresholdHint')}
        >
          <NumberInput
            label={t('option.temporal.motionThreshold')}
            value={step.thsad}
            range={{ min: 16, max: 2048 }}
            disabled={!on}
            onChange={(thsad) => change({ thsad })}
          />
        </Field>
        <BlockSizeField
          value={step.blockSize}
          disabled={!on}
          onChange={(blockSize) => change({ blockSize })}
        />
      </div>
    </Advanced>
  );
}
