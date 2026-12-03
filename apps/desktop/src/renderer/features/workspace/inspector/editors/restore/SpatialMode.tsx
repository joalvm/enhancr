import { useMessages } from '@i18n';
import { ToggleRow } from '@ui';
import { withMode } from '../../../lib/steps';
import { useStep } from '../../hooks/use-step';

/** A gentle second pass over the whole picture, for noise the first one leaves. How gentle is an expert's number, under Advanced. */
export function SpatialMode() {
  const { t } = useMessages('workspace');
  const { step, update } = useStep();

  if (step.kind !== 'restore') {
    return null;
  }

  return (
    <ToggleRow
      label={t('restore.fix.spatial')}
      hint={t('restore.fixHint.spatial')}
      checked={step.spatial.enabled}
      onToggle={(enabled) => update((current) => withMode(current, 'spatial', { enabled }))}
    />
  );
}
