import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';

/** Softens the steps a sky or a shadow shows instead of a smooth gradient. Its thresholds are an expert's numbers, under Advanced. */
export function DebandMode() {
  const { t } = useMessages('workspace');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  return (
    <ToggleRow
      label={t('restore.fix.deband')}
      hint={t('restore.fixHint.deband')}
      checked={step.deband.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'deband', { enabled }))}
    />
  );
}
