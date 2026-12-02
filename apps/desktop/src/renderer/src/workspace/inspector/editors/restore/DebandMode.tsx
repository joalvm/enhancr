import { msg } from '../../../../app/messages';
import { ToggleRow } from '../../../../components/ui/ToggleRow';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';

/** Softens the steps a sky or a shadow shows instead of a smooth gradient. Its thresholds are an expert's numbers, under Advanced. */
export function DebandMode() {
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  return (
    <ToggleRow
      label={msg.restore.fix.deband}
      hint={msg.restore.fixHint.deband}
      checked={step.deband.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'deband', { enabled }))}
    />
  );
}
