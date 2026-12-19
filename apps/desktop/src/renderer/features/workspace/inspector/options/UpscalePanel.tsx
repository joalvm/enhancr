import { OUTPUT_SIZES, type UpscaleStep } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced, Field, Select, SwitchField } from '@ui';
import { useStore } from 'zustand';
import { modelName } from '../../../../shell/model-label';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { modelOptions } from '../../lib/models';
import { memberOf } from '../../lib/options';
import { sizeOptions } from '../../lib/output-size';
import { TILE_SIZES, withTiling } from '../../lib/steps';
import { modelFor, upscaleEffect } from '../../lib/summary';
import { useOption } from '../hooks/use-option';

type UpscaleChange = Partial<Omit<UpscaleStep, 'id' | 'kind'>>;

/** The uses whose models come with a sentence of their own about when to pick them. */
const HINTED = ['liveAction', 'animation'] as const;

/** What the size select says for a step saved without a size: it goes by its model. */
const BY_MODEL = '';

/** The size the backend picks when tiles are on and no tile is named. */
const AUTOMATIC_TILE = '';

/** What size the picture ends at; which model gets it there, and whether it works in tiles, sit under Advanced. */
export function UpscalePanel() {
  const { t, i18n } = useMessages('workspace');
  const { t: tc } = useMessages('common');
  const { on, before, step, set } = useOption('upscale');
  const catalog = useStore(modelsStore, selectCatalog);

  if (step === undefined) {
    return null;
  }

  const model = modelFor(step, catalog);
  const use = model?.use ?? null;
  const hint = HINTED.find((kind) => kind === use) ?? 'other';
  const change = (next: UpscaleChange) => set((current) => ({ ...current, ...next }));
  const setSize = (value: string) => {
    const size = memberOf(OUTPUT_SIZES, value);

    if (size !== undefined) {
      change({ size });
    }
  };

  return (
    <>
      <Field label={t('upscale.size')}>
        <Select
          label={t('upscale.size')}
          options={sizeOptions(before, step.size, i18n)}
          value={step.size === undefined ? BY_MODEL : String(step.size)}
          placeholder={t('upscale.sizeUnset')}
          disabled={!on}
          onChange={setSize}
        />
      </Field>
      <Advanced
        label={tc('advanced')}
        {...(model === undefined ? {} : { summary: modelName(model, i18n) })}
      >
        <Field label={t('upscale.model')}>
          <Select
            label={t('upscale.model')}
            options={modelOptions(
              catalog,
              'upscale',
              step.model,
              (option) => upscaleEffect(step, before, option, i18n),
              i18n,
            )}
            value={step.model}
            disabled={!on}
            onChange={(id) => change({ model: id })}
          />
        </Field>
        <p className="text-xs leading-snug text-muted">{t(`upscale.useHint.${hint}`)}</p>
        <SwitchField
          label={t('upscale.tiling')}
          hint={t('upscale.tilingHint')}
          checked={step.tiling}
          disabled={!on}
          onChange={(tiling) => set((current) => withTiling(current, tiling))}
        />
        {step.tiling ? (
          <Field label={t('upscale.tileSize')}>
            <Select
              label={t('upscale.tileSize')}
              options={[
                { value: AUTOMATIC_TILE, label: t('upscale.tileSizeAuto') },
                ...TILE_SIZES.map((size) => ({ value: size, label: size })),
              ]}
              value={step.tileSize ?? AUTOMATIC_TILE}
              disabled={!on}
              onChange={(size) =>
                set((current) =>
                  withTiling(current, true, size === AUTOMATIC_TILE ? undefined : size),
                )
              }
            />
          </Field>
        ) : null}
      </Advanced>
    </>
  );
}
