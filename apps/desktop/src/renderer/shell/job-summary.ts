import type { JobSpec, JobStep, JobStepKind, ModelInfo, UpscaleStep } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';

const DEFAULT_I18N = createI18n('en');

/**
 * The restore fixes in the order a person meets them: the one that matters most
 * first, the ones only an expert reaches for last.
 */
const SHOWN_FIXES = ['denoiseML', 'temporal', 'sharpen', 'deband', 'spatial', 'grain'] as const;

/** The catalog entry a step names, or undefined for one the backend does not list. */
export function modelFor(
  step: JobStep,
  catalog: readonly ModelInfo[] | null,
): ModelInfo | undefined {
  return 'model' in step && step.model
    ? catalog?.find((model) => model.id === step.model)
    : undefined;
}

const NAMED = 2;
const SEPARATOR = ' · ';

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

/** What a step does to the picture, in a person's words — the one line under its title. */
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
          on.map((mode) => i18n.t(`workspace:restore.fix.${mode}`)),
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

  // The standalone enhancement kinds have no card of their own in the UI yet — nothing to spell.
  return '';
}

/** One step as a few characters: `Limpiar imagen`, `4K`, `×2 fps`. */
function stepChip(step: JobStep, model: ModelInfo | undefined, i18n: I18nInstance): string {
  if (step.kind === 'restore') {
    return i18n.t('workspace:step.chip.restore');
  }

  if (step.kind === 'upscale' && step.size !== undefined) {
    return sizeName(step.size, i18n);
  }

  if (step.kind === 'upscale') {
    return model?.scale == null
      ? (model?.name ?? step.model)
      : i18n.t('workspace:step.chip.upscale', { scale: model.scale });
  }

  if (step.kind === 'interpolate') {
    return i18n.t('workspace:step.chip.interpolate', { multiplier: step.multiplier });
  }

  return '';
}

/** A whole job on one short line: `Limpiar imagen · 4K · ×2 fps`. */
export function recipeOf(
  spec: JobSpec,
  catalog: readonly ModelInfo[] | null,
  i18n: I18nInstance = DEFAULT_I18N,
): string {
  return spec.steps.map((step) => stepChip(step, modelFor(step, catalog), i18n)).join(SEPARATOR);
}

/** Each step of a job by name, with what it does — the recipe written out. */
export function recipeSteps(
  spec: JobSpec,
  catalog: readonly ModelInfo[] | null,
  i18n: I18nInstance = DEFAULT_I18N,
): { id: string; name: string; summary: string }[] {
  return spec.steps.map((step) => ({
    id: step.id,
    // Only the card kinds have names yet; a standalone step cannot be in a saved job until the UI makes one.
    name: i18n.t(`workspace:step.name.${step.kind as JobStepKind}`),
    summary: stepSummary(step, modelFor(step, catalog), i18n),
  }));
}
