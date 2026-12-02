import type { RestoreStep } from '@contracts';
import { useStore } from 'zustand';
import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { FieldGroup } from '../../../components/ui/FieldGroup';
import { NumberInput } from '../../../components/ui/NumberInput';
import { Segmented } from '../../../components/ui/Segmented';
import { Select } from '../../../components/ui/Select';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { BLOCK_SIZE_OPTIONS, blockSizeOf } from '../../lib/options';
import { withMode } from '../../lib/steps';
import { useStep } from '../hooks/use-step';

/** The numbers behind the fixes that clean the picture — the whole range the contract allows, for each one that is on. */
export function RestoreNoiseAdvanced() {
  const { step, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);

  if (step.kind !== 'restore') {
    return null;
  }

  const deband = (change: Partial<RestoreStep['deband']>) =>
    update((current) => withMode(current, 'deband', change));
  const temporal = (change: Partial<RestoreStep['temporal']>) =>
    update((current) => withMode(current, 'temporal', change));
  const noise = (change: Partial<RestoreStep['denoiseML']>) =>
    update((current) => withMode(current, 'denoiseML', change));
  const leftover = (change: Partial<RestoreStep['spatial']>) =>
    update((current) => withMode(current, 'spatial', change));

  return (
    <div data-part="restore-noise-advanced" className="flex flex-col gap-4">
      {step.deband.enabled ? (
        <FieldGroup title={msg.restore.fix.deband}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={msg.restore.radius} hint={msg.restore.radiusHint}>
              <NumberInput
                label={msg.restore.radius}
                value={step.deband.range}
                range={{ min: 1, max: 255 }}
                onChange={(range) => deband({ range })}
              />
            </Field>
            <Field label={msg.restore.brightnessThreshold}>
              <NumberInput
                label={msg.restore.brightnessThreshold}
                value={step.deband.y}
                range={{ min: 0, max: 255 }}
                onChange={(y) => deband({ y })}
              />
            </Field>
            <Field label={msg.restore.colorThreshold}>
              <NumberInput
                label={msg.restore.colorThreshold}
                value={step.deband.cb}
                range={{ min: 0, max: 255 }}
                onChange={(color) => deband({ cb: color, cr: color })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
      {step.temporal.enabled ? (
        <FieldGroup title={msg.restore.fix.temporal}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={msg.restore.motionThreshold} hint={msg.restore.motionThresholdHint}>
              <NumberInput
                label={msg.restore.motionThreshold}
                value={step.temporal.thsad}
                range={{ min: 16, max: 2048 }}
                onChange={(thsad) => temporal({ thsad })}
              />
            </Field>
            <Field label={msg.restore.blockSize}>
              <Segmented
                label={msg.restore.blockSize}
                options={BLOCK_SIZE_OPTIONS}
                value={String(step.temporal.blockSize)}
                onChange={(value) => temporal({ blockSize: blockSizeOf(value) })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
      {step.denoiseML.enabled ? (
        <FieldGroup title={msg.restore.fix.denoiseML}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <div className="col-span-2">
              <Field label={msg.restore.noiseModel} hint={msg.restore.noiseModelHint}>
                <Select
                  label={msg.restore.noiseModel}
                  options={modelOptions(catalog, 'restore', step.model ?? '')}
                  value={step.model ?? ''}
                  onChange={(model) =>
                    update((current) =>
                      current.kind === 'restore' ? { ...current, model } : current,
                    )
                  }
                />
              </Field>
            </div>
            <Field label={msg.restore.noiseLevel} hint={msg.restore.noiseLevelHint}>
              <NumberInput
                label={msg.restore.noiseLevel}
                value={step.denoiseML.sigma}
                range={{ min: 1, max: 100 }}
                onChange={(sigma) => noise({ sigma })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
      {step.spatial.enabled ? (
        <FieldGroup title={msg.restore.fix.spatial}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field label={msg.restore.strength}>
              <NumberInput
                label={msg.restore.strength}
                value={step.spatial.sigma}
                range={{ min: 0.1, max: 10, step: 0.1 }}
                onChange={(sigma) => leftover({ sigma })}
              />
            </Field>
            <Field label={msg.restore.blockSize}>
              <Segmented
                label={msg.restore.blockSize}
                options={BLOCK_SIZE_OPTIONS}
                value={String(step.spatial.blockSize)}
                onChange={(value) => leftover({ blockSize: blockSizeOf(value) })}
              />
            </Field>
          </div>
        </FieldGroup>
      ) : null}
    </div>
  );
}
