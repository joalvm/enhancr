import type { DebandStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, NumberInput } from '@ui';
import { useOption } from '../hooks/use-option';

type DebandChange = Partial<Omit<DebandStep, 'id' | 'kind'>>;

/** The numbers behind the banding fix: how far it looks, and what counts as a step in a gradient. */
export function DebandPanel() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, step, set } = useOption('deband');

  if (step === undefined) {
    return null;
  }

  const change = (next: DebandChange) => set((current) => ({ ...current, ...next }));

  return (
    <Advanced label={tc('advanced')}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        <Field label={t('option.deband.radius')} hint={t('option.deband.radiusHint')}>
          <NumberInput
            label={t('option.deband.radius')}
            value={step.range}
            range={{ min: 1, max: 255 }}
            disabled={!on}
            onChange={(range) => change({ range })}
          />
        </Field>
        <Field label={t('option.deband.brightnessThreshold')}>
          <NumberInput
            label={t('option.deband.brightnessThreshold')}
            value={step.y}
            range={{ min: 0, max: 255 }}
            disabled={!on}
            onChange={(y) => change({ y })}
          />
        </Field>
        <Field label={t('option.deband.colorThreshold')}>
          <NumberInput
            label={t('option.deband.colorThreshold')}
            value={step.cb}
            range={{ min: 0, max: 255 }}
            disabled={!on}
            onChange={(color) => change({ cb: color, cr: color })}
          />
        </Field>
      </div>
    </Advanced>
  );
}
