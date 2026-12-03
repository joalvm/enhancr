import { useMessages } from '@i18n';
import { Field, Select, SwitchField } from '@ui';
import { useMemo } from 'react';
import { TILE_SIZES, withTiling } from '../../lib/steps';
import { useStep } from '../hooks/use-step';

/** The size the backend picks when tiles are on and no tile is named. */
const AUTOMATIC_TILE = '';

/** How a weaker graphics card is helped through a big picture: work on it piece by piece. */
export function UpscaleAdvanced() {
  const { t } = useMessages('workspace');
  const { step, update } = useStep();
  const tileOptions = useMemo(
    () => [
      { value: AUTOMATIC_TILE, label: t('upscale.tileSizeAuto') },
      ...TILE_SIZES.map((size) => ({ value: size, label: size })),
    ],
    [t],
  );

  if (step.kind !== 'upscale') {
    return null;
  }

  const tile = (tiling: boolean, tileSize?: string) =>
    update((current) =>
      current.kind === 'upscale' ? withTiling(current, tiling, tileSize) : current,
    );

  return (
    <div data-part="upscale-advanced" className="flex flex-col gap-3">
      <SwitchField
        label={t('upscale.tiling')}
        hint={t('upscale.tilingHint')}
        checked={step.tiling}
        onChange={(tiling) => tile(tiling)}
      />
      {step.tiling ? (
        <Field label={t('upscale.tileSize')}>
          <Select
            label={t('upscale.tileSize')}
            options={tileOptions}
            value={step.tileSize ?? AUTOMATIC_TILE}
            onChange={(size) => tile(true, size === AUTOMATIC_TILE ? undefined : size)}
          />
        </Field>
      ) : null}
    </div>
  );
}
