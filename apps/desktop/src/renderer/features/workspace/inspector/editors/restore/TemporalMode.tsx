import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';

/** Calms the noise that shimmers from one frame to the next. What it forgives as movement is an expert's number, under Advanced. */
export function TemporalMode() {
  const { t } = useMessages('workspace');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  return (
    <ToggleRow
      label={t('restore.fix.temporal')}
      hint={t('restore.fixHint.temporal')}
      checked={step.temporal.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'temporal', { enabled }))}
    />
  );
}
