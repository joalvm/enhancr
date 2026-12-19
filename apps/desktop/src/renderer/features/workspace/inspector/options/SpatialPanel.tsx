import type { SpatialStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput } from '@ui';
import { useOption } from '../hooks/use-option';
import { BlockSizeField } from './BlockSizeField';

type SpatialChange = Partial<Omit<SpatialStep, 'id' | 'kind'>>;

/** How gentle the second pass is, and how big the blocks it works on are. */
export function SpatialPanel() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('spatial');

  if (step === undefined) {
    return null;
  }

  const change = (next: SpatialChange) => set((current) => ({ ...current, ...next }));

  return (
    <Advanced label={tc('advanced')}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        <Field label={t('option.strength')}>
          <NumberInput
            label={t('option.strength')}
            value={step.sigma}
            range={{ min: 0.1, max: 10, step: 0.1 }}
            disabled={!on}
            onChange={(sigma) => change({ sigma })}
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
