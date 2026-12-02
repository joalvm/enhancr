import { msg } from '../../../app/messages';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { SwitchField } from '../../../components/ui/SwitchField';
import { TILE_SIZES, withTiling } from '../../lib/steps';
import { useStep } from '../hooks/use-step';

/** The size the backend picks when tiles are on and no tile is named. */
const AUTOMATIC_TILE = '';

const TILE_OPTIONS = [
  { value: AUTOMATIC_TILE, label: msg.upscale.tileSizeAuto },
  ...TILE_SIZES.map((size) => ({ value: size, label: size })),
];

/** How a weaker graphics card is helped through a big picture: work on it piece by piece. */
export function UpscaleAdvanced() {
  const { step, update } = useStep();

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
        label={msg.upscale.tiling}
        hint={msg.upscale.tilingHint}
        checked={step.tiling}
        onChange={(tiling) => tile(tiling)}
      />
      {step.tiling ? (
        <Field label={msg.upscale.tileSize}>
          <Select
            label={msg.upscale.tileSize}
            options={TILE_OPTIONS}
            value={step.tileSize ?? AUTOMATIC_TILE}
            onChange={(size) => tile(true, size === AUTOMATIC_TILE ? undefined : size)}
          />
        </Field>
      ) : null}
    </div>
  );
}
