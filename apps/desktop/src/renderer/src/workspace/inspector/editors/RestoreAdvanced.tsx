import { msg } from '../../../app/messages';
import { hasWork } from '../../lib/steps';
import { useStep } from '../hooks/use-step';
import { RestoreDetailAdvanced } from './RestoreDetailAdvanced';
import { RestoreNoiseAdvanced } from './RestoreNoiseAdvanced';

/** Everything a clean-up step hides from an everyday user: the numbers behind each fix that is on. */
export function RestoreAdvanced() {
  const { step } = useStep();

  // With nothing switched on there is nothing to tune: say so rather than open onto blank space.
  if (step.kind === 'restore' && !hasWork(step)) {
    return <p className="text-xs text-muted">{msg.restore.advancedEmpty}</p>;
  }

  return (
    <>
      <RestoreNoiseAdvanced />
      <RestoreDetailAdvanced />
    </>
  );
}
