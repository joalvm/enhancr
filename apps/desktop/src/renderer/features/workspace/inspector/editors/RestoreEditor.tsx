import { useMessages } from '@i18n';
import { Advanced } from '@ui';
import { RestoreAdvanced } from './RestoreAdvanced';
import { DenoiseMode } from './restore/DenoiseMode';
import { SharpenMode } from './restore/SharpenMode';
import { TemporalMode } from './restore/TemporalMode';

/** How many fixes wait under Advanced: banding, leftover noise and grain. */
const ADVANCED_FIXES = 3;

/** A clean-up as a person chooses it: the three fixes most videos need, the rest folded away. */
export function RestoreEditor() {
  const { t } = useMessages('workspace');

  return (
    <>
      <DenoiseMode />
      <TemporalMode />
      <SharpenMode />
      <Advanced label={t('restore.more', { count: ADVANCED_FIXES })}>
        <RestoreAdvanced />
      </Advanced>
    </>
  );
}
