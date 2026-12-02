import { msg } from '../../../../app/messages';
import { ToggleRow } from '../../../../components/ui/ToggleRow';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Makes edges and details crisper; how much is the one thing a person tunes. */
export function SharpenMode() {
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.sharpen;

  return (
    <ToggleRow
      label={msg.restore.fix.sharpen}
      hint={msg.restore.fixHint.sharpen}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'sharpen', { enabled }))}
    >
      <StrengthSlider
        label={msg.common.strength}
        setting="sharpen"
        value={mode.strength}
        onChange={(strength) => update((current) => withMode(current, 'sharpen', { strength }))}
      />
    </ToggleRow>
  );
}
