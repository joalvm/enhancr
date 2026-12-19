import type {
  DebandStep,
  DenoiseStep,
  GrainStep,
  JobStep,
  ModelInfo,
  OptionKind,
  SharpenStep,
  SpatialStep,
  TemporalStep,
  UpscaleStep,
} from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import { dimensionsOf, type Facts } from './facts';
import { passes } from './output-size';
import { after } from './stages';

const DEFAULT_I18N = createI18n('en');

const SEPARATOR = ' · ';

/** The catalog entry a step names, or undefined for one the backend does not list. */
export function modelFor(
  step: JobStep,
  catalog: readonly ModelInfo[] | null,
): ModelInfo | undefined {
  return 'model' in step && step.model
    ? catalog?.find((model) => model.id === step.model)
    : undefined;
}

/**
 * The restore fixes in the order a person meets them: the one that matters most
 * first, the ones only an expert reaches for last.
 */
const SHOWN_FIXES = ['denoiseML', 'temporal', 'sharpen', 'deband', 'spatial', 'grain'] as const;

/** The option each fix of the legacy clean-up became. */
const FIX_OPTION: Record<(typeof SHOWN_FIXES)[number], OptionKind> = {
  denoiseML: 'denoise',
  temporal: 'temporal',
  sharpen: 'sharpen',
  deband: 'deband',
  spatial: 'spatial',
  grain: 'grain',
};

const NAMED = 2;

function listed(names: readonly string[], i18n: I18nInstance): string {
  if (names.length <= NAMED) {
    return names.join(SEPARATOR);
  }

  const extra = i18n.t('workspace:step.more', { count: names.length - NAMED });
  return `${names.slice(0, NAMED).join(SEPARATOR)}${SEPARATOR}${extra}`;
}

/** The standard size a step asks for, as a person names it — `4K`. */
function sizeName(size: NonNullable<UpscaleStep['size']>, i18n: I18nInstance): string {
  return i18n.t(`workspace:upscale.sizes.${size}`);
}

/** What a model makes of the picture on its own — for a step saved before sizes existed. */
function byModel(model: ModelInfo | undefined, i18n: I18nInstance): string {
  if (model?.scale == null) {
    return i18n.t('workspace:step.sizeByModel');
  }

  return model.use === null
    ? i18n.t('workspace:step.bigger', { scale: model.scale })
    : i18n.t('workspace:step.byModel', {
        use: i18n.t(`models:uses.${model.use}`),
        scale: model.scale,
      });
}

/** What an upscale does to the picture: the size asked for, or what its model makes on its own. */
function upscaleSummary(
  step: UpscaleStep,
  model: ModelInfo | undefined,
  i18n: I18nInstance,
): string {
  const made =
    step.size === undefined
      ? byModel(model, i18n)
      : i18n.t('workspace:upscale.makesIt', { size: sizeName(step.size, i18n) });

  return step.tiling ? `${made}${SEPARATOR}${i18n.t('workspace:step.tiled')}` : made;
}

/** How hard a fix works, next to its name — the one number a person tunes. */
function strengthSummary(name: string, value: string, i18n: I18nInstance): string {
  return i18n.t('workspace:option.withStrength', { name, value });
}

/** What a standalone option does to the picture: its name, and its everyday value when it has one. */
function optionSummary(
  step: DebandStep | TemporalStep | DenoiseStep | SpatialStep | SharpenStep | GrainStep,
  i18n: I18nInstance,
): string {
  const name = i18n.t(`workspace:option.${step.kind}.name`);

  if (step.kind === 'denoise') {
    return strengthSummary(name, String(step.sigma), i18n);
  }

  if (step.kind === 'sharpen') {
    return strengthSummary(name, `${String(Math.round(step.strength * 100))}%`, i18n);
  }

  if (step.kind === 'grain') {
    return strengthSummary(name, String(step.strength), i18n);
  }

  return name;
}

/** What a step does to the picture, in a person's words — the one line beside its name. */
export function stepSummary(
  step: JobStep,
  model: ModelInfo | undefined,
  i18n: I18nInstance = DEFAULT_I18N,
): string {
  if (step.kind === 'restore') {
    const on = SHOWN_FIXES.filter((mode) => step[mode].enabled);

    return on.length === 0
      ? i18n.t('workspace:step.nothingOn')
      : listed(
          on.map((mode) => i18n.t(`workspace:option.${FIX_OPTION[mode]}.name`)),
          i18n,
        );
  }

  if (step.kind === 'upscale') {
    return upscaleSummary(step, model, i18n);
  }

  if (step.kind === 'interpolate') {
    return step.sceneDetection
      ? i18n.t('workspace:step.scenes')
      : i18n.t('workspace:step.noScenes');
  }

  return optionSummary(step, i18n);
}

/** What a resolution model does to the picture coming into the step, for the menu to say under its name. */
export function upscaleEffect(
  step: UpscaleStep,
  before: Facts,
  model: ModelInfo,
  i18n: I18nInstance = DEFAULT_I18N,
): string | undefined {
  if (step.size !== undefined) {
    const times = passes(before.width, before.height, model.scale, step.size);

    // Every model reaches the size asked; what sets them apart is how many passes it takes.
    if (times === null) {
      return undefined;
    }

    return i18n.t(times === 1 ? 'workspace:step.onePass' : 'workspace:step.twoPasses');
  }

  if (model.scale === null) {
    return i18n.t('workspace:step.sizeByModel');
  }

  const size = dimensionsOf(after(step, before, model));

  return size === null
    ? i18n.t('workspace:step.bigger', { scale: model.scale })
    : i18n.t('workspace:upscale.makesIt', { size });
}
