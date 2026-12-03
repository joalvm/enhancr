import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Clears grain and speckle from the picture; how hard it works is the one thing a person tunes. */
export function DenoiseMode() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.denoiseML;

  return (
    <ToggleRow
      label={t('restore.fix.denoiseML')}
      hint={t('restore.fixHint.denoiseML')}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'denoiseML', { enabled }))}
    >
      <StrengthSlider
        label={tc('strength')}
        setting="denoise"
        value={mode.sigma}
        onChange={(sigma) => update((current) => withMode(current, 'denoiseML', { sigma }))}
      />
    </ToggleRow>
  );
}
