import type { JobSpec, JobStep, ModelInfo, UpscaleStep } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import { modelFor, stepSummary } from '../features/workspace';

// The queue reads which model a step names through the shell: features do not import each other.
export { modelFor };

const DEFAULT_I18N = createI18n('en');

const SEPARATOR = ' · ';

/** The standard size a step asks for, as a person names it — `4K`. */
function sizeName(size: NonNullable<UpscaleStep['size']>, i18n: I18nInstance): string {
  return i18n.t(`workspace:upscale.sizes.${size}`);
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

  return i18n.t(`workspace:option.${step.kind}.name`);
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
    // A clean-up only shows up in jobs saved by an old version: it keeps the name it had.
    name:
      step.kind === 'restore'
        ? i18n.t('workspace:step.name.restore')
        : i18n.t(`workspace:option.${step.kind}.name`),
    summary: stepSummary(step, modelFor(step, catalog), i18n),
  }));
}
