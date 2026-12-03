import type { InterpolateStep } from '@contracts';
import { useMessages } from '@i18n';
import { Field, Segmented } from '@ui';
import { multiplierOf, smoothnessOptions } from '../../lib/options';
import { NO_FACTS } from '../../lib/stages';
import { useChain } from '../hooks/use-chain';
import { useStep } from '../hooks/use-step';

type InterpolateChange = Partial<Omit<InterpolateStep, 'id' | 'kind'>>;

/** How much smoother movement gets. Each choice says how many frames per second it gives this video. */
export function InterpolateEditor() {
  const { t, locale, i18n } = useMessages('workspace');
  const { step, index, update } = useStep();
  const { facts } = useChain();

  if (step.kind !== 'interpolate') {
    return null;
  }

  const before = facts[index] ?? NO_FACTS;
  const set = (change: InterpolateChange) =>
    update((current) => (current.kind === 'interpolate' ? { ...current, ...change } : current));

  return (
    <Field label={t('interpolate.smoothness')} hint={t('interpolate.smoothnessHint')}>
      <Segmented
        label={t('interpolate.smoothness')}
        options={smoothnessOptions(before.fps, i18n, locale)}
        value={String(step.multiplier)}
        onChange={(value) => set({ multiplier: multiplierOf(value) })}
      />
    </Field>
  );
}
