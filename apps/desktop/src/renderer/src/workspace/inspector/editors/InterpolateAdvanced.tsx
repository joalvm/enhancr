import type { InterpolateStep } from '@contracts';
import { useStore } from 'zustand';
import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { NumberInput } from '../../../components/ui/NumberInput';
import { Select } from '../../../components/ui/Select';
import { SwitchField } from '../../../components/ui/SwitchField';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { useStep } from '../hooks/use-step';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** What an expert may want from smooth motion: which model draws the frames, and how surely a cut is told from movement. */
export function InterpolateAdvanced() {
  const { step, update } = useStep();
  const catalog = useStore(modelsStore, selectCatalog);

  if (step.kind !== 'interpolate') {
    return null;
  }

  const set = (change: InterpolateChange) =>
    update((current) => (current.kind === 'interpolate' ? { ...current, ...change } : current));

  return (
    <div data-part="interpolate-advanced" className="flex flex-col gap-3">
      <Field label={msg.interpolate.model}>
        <Select
          label={msg.interpolate.model}
          options={modelOptions(catalog, 'interpolate', step.model)}
          value={step.model}
          onChange={(model) => set({ model })}
        />
      </Field>
      <SwitchField
        label={msg.interpolate.sceneDetection}
        hint={msg.interpolate.sceneDetectionHint}
        checked={step.sceneDetection}
        onChange={(sceneDetection) => set({ sceneDetection })}
      />
      {step.sceneDetection ? (
        <Field label={msg.interpolate.sceneThreshold}>
          <NumberInput
            label={msg.interpolate.sceneThreshold}
            value={step.sceneThreshold}
            range={{ min: 0.05, max: 1, step: 0.01 }}
            onChange={(sceneThreshold) => set({ sceneThreshold })}
          />
        </Field>
      ) : null}
    </div>
  );
}
