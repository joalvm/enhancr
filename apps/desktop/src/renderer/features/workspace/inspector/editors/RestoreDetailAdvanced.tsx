import type { RestoreStep } from '@contracts';
import { useMessages } from '@i18n';
import { Field, FieldGroup, NumberInput } from '@ui';
import { withMode } from '../../lib/steps';
import { useStep } from '../hooks/use-step';

/** The numbers behind the fixes that shape detail — the whole range the contract allows, for each one that is on. */
export function RestoreDetailAdvanced() {
  const { t } = useMessages('workspace');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const sharpen = (change: Partial<RestoreStep['sharpen']>) =>
    update((current) => withMode(current, 'sharpen', change));
  const grain = (change: Partial<RestoreStep['grain']>) =>
    update((current) => withMode(current, 'grain', change));

  return (
    <div data-part="restore-detail-advanced" className="flex flex-col gap-4">
      {step.sharpen.enabled ? (
        <FieldGroup title={t('restore.fix.sharpen')}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={t('restore.strength')}>
              <NumberInput
                label={t('restore.strength')}
                value={step.sharpen.strength}
                range={{ min: 0, max: 1, step: 0.05 }}
                onChange={(strength) => sharpen({ strength })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
      {step.grain.enabled ? (
        <FieldGroup title={t('restore.fix.grain')}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={t('restore.strength')}>
              <NumberInput
                label={t('restore.strength')}
                value={step.grain.strength}
                range={{ min: 0, max: 20 }}
                onChange={(strength) => grain({ strength })}
              />
            </Field>
            <Field label={t('restore.seed')} hint={t('restore.seedHint')}>
              <NumberInput
                label={t('restore.seed')}
                value={step.grain.seed}
                range={{ min: 0 }}
                onChange={(seed) => grain({ seed })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
    </div>
  );
}
