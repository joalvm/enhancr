import { msg } from '../../../../app/messages';
import { ToggleRow } from '../../../../components/ui/ToggleRow';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Clears grain and speckle from the picture; how hard it works is the one thing a person tunes. */
export function DenoiseMode() {
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.denoiseML;

  return (
    <ToggleRow
      label={msg.restore.fix.denoiseML}
      hint={msg.restore.fixHint.denoiseML}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'denoiseML', { enabled }))}
    >
      <StrengthSlider
        label={msg.common.strength}
        setting="denoise"
        value={mode.sigma}
        onChange={(sigma) => update((current) => withMode(current, 'denoiseML', { sigma }))}
      />
    </ToggleRow>
  );
}
