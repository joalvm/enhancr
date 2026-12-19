import type { TemporalStep } from '@contracts';
import { useMessages } from '@i18n';
import { Field, Segmented } from '@ui';
import { BLOCK_SIZE_OPTIONS, blockSizeOf } from '../../lib/options';

type BlockSizeFieldProps = {
  /** The size the fix compares right now. */
  value: TemporalStep['blockSize'];
  disabled: boolean;
  onChange: (value: TemporalStep['blockSize']) => void;
};

/** How big the blocks a fix compares — the same choice for every fix that works in blocks. */
export function BlockSizeField({ value, disabled, onChange }: BlockSizeFieldProps) {
  const { t } = useMessages('workspace');

  return (
    <Field label={t('option.blockSize')}>
      <Segmented
        label={t('option.blockSize')}
        options={BLOCK_SIZE_OPTIONS}
        value={String(value)}
        disabled={disabled}
        onChange={(size) => onChange(blockSizeOf(size))}
      />
    </Field>
  );
}
