import { msg } from '../../../../app/messages';
import { ToggleRow } from '../../../../components/ui/ToggleRow';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';

/** A gentle second pass over the whole picture, for noise the first one leaves. How gentle is an expert's number, under Advanced. */
export function SpatialMode() {
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  return (
    <ToggleRow
      label={msg.restore.fix.spatial}
      hint={msg.restore.fixHint.spatial}
      checked={step.spatial.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'spatial', { enabled }))}
    />
  );
}
