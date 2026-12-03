import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';
import { StrengthSlider } from '../StrengthSlider';

/** Makes edges and details crisper; how much is the one thing a person tunes. */
export function SharpenMode() {
  const { t } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  const mode = step.sharpen;

  return (
    <ToggleRow
      label={t('restore.fix.sharpen')}
      hint={t('restore.fixHint.sharpen')}
      checked={mode.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'sharpen', { enabled }))}
    >
      <StrengthSlider
        label={tc('strength')}
        setting="sharpen"
        value={mode.strength}
        onChange={(strength) => update((current) => withMode(current, 'sharpen', { strength }))}
      />
    </ToggleRow>
  );
}
