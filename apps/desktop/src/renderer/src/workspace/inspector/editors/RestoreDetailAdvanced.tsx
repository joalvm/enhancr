import type { RestoreStep } from '@contracts';
import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { FieldGroup } from '../../../components/ui/FieldGroup';
import { NumberInput } from '../../../components/ui/NumberInput';
import { withMode } from '../../lib/steps';
import { useStep } from '../hooks/use-step';

/** The numbers behind the fixes that shape detail — the whole range the contract allows, for each one that is on. */
export function RestoreDetailAdvanced() {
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
        <FieldGroup title={msg.restore.fix.sharpen}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={msg.restore.strength}>
              <NumberInput
                label={msg.restore.strength}
                value={step.sharpen.strength}
                range={{ min: 0, max: 1, step: 0.05 }}
                onChange={(strength) => sharpen({ strength })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
      {step.grain.enabled ? (
        <FieldGroup title={msg.restore.fix.grain}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={msg.restore.strength}>
              <NumberInput
                label={msg.restore.strength}
                value={step.grain.strength}
                range={{ min: 0, max: 20 }}
                onChange={(strength) => grain({ strength })}
              />
            </Field>
            <Field label={msg.restore.seed} hint={msg.restore.seedHint}>
              <NumberInput
                label={msg.restore.seed}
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
