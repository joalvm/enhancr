import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Puts a film's texture back so a cleaned picture does not look flat; how much is the one thing a person tunes. */
export function GrainMode() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.grain;

  return (
    <ToggleRow
      label={t('restore.fix.grain')}
      hint={t('restore.fixHint.grain')}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'grain', { enabled }))}
    >
      <StrengthSlider
        label={tc('strength')}
        setting="grain"
        value={mode.strength}
        onChange={(strength) => update((current) => withMode(current, 'grain', { strength }))}
      />
    </ToggleRow>
  );
}
