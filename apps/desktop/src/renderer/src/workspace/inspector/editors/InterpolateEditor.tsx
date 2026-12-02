import type { InterpolateStep } from '@contracts';
import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { Segmented } from '../../../components/ui/Segmented';
import { multiplierOf, smoothnessOptions } from '../../lib/options';
import { NO_FACTS } from '../../lib/stages';
import { useChain } from '../hooks/use-chain';
import { useStep } from '../hooks/use-step';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** How much smoother movement gets. Each choice says how many frames per second it gives this video. */
export function InterpolateEditor() {
  const { step, index, update } = useStep();
  const { facts } = useChain();

  if (step.kind !== 'interpolate') {
    return null;
  }

  const before = facts[index] ?? NO_FACTS;
  const set = (change: InterpolateChange) =>
    update((current) => (current.kind === 'interpolate' ? { ...current, ...change } : current));

  return (
    <Field label={msg.interpolate.smoothness} hint={msg.interpolate.smoothnessHint}>
      <Segmented
        label={msg.interpolate.smoothness}
        options={smoothnessOptions(before.fps)}
        value={String(step.multiplier)}
        onChange={(value) => set({ multiplier: multiplierOf(value) })}
      />
    </Field>
  );
}
