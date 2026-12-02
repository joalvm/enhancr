import { msg } from '../../../../app/messages';
import { ToggleRow } from '../../../../components/ui/ToggleRow';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Puts a film's texture back so a cleaned picture does not look flat; how much is the one thing a person tunes. */
export function GrainMode() {
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.grain;

  return (
    <ToggleRow
      label={msg.restore.fix.grain}
      hint={msg.restore.fixHint.grain}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'grain', { enabled }))}
    >
      <StrengthSlider
        label={msg.common.strength}
        setting="grain"
        value={mode.strength}
        onChange={(strength) => update((current) => withMode(current, 'grain', { strength }))}
      />
    </ToggleRow>
  );
}
