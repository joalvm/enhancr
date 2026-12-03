import type { JobSpec, JobStep, ModelInfo } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';

const DEFAULT_I18N = createI18n('en');

/**
 * The restore fixes in the order a person meets them: the one that matters most
 * first, the ones only an expert reaches for last.
 */
export const SHOWN_FIXES = [
  'denoiseML',
  'temporal',
  'deband',
  'spatial',
  'sharpen',
  'grain',
] as const;

export type ShownFix = (typeof SHOWN_FIXES)[number];

/** The catalog entry a step names, or undefined for one the backend does not list. */
export function modelFor(
  step: JobStep,
  catalog: readonly ModelInfo[] | null,
): ModelInfo | undefined {
  return step.model ? catalog?.find((model) => model.id === step.model) : undefined;
}

function sizeOf(scale: number | null, i18n: I18nInstance): string {
  return scale === null
    ? i18n.t('workspace:step.sizeByModel')
    : i18n.t('workspace:step.bigger', { scale });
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
    const size = sizeOf(model?.scale ?? null, i18n);

    return step.tiling ? `${size} · ${i18n.t('workspace:step.tiled')}` : size;
  }

  return i18n.t('workspace:step.moreFrames', { multiplier: step.multiplier });
}

/** A whole job on one line: what happens to its video, step after step. */
export function jobSummary(
  spec: JobSpec,
  catalog: readonly ModelInfo[] | null,
  i18n: I18nInstance = DEFAULT_I18N,
): string {
  return spec.steps.map((step) => stepSummary(step, modelFor(step, catalog), i18n)).join('  ·  ');
}
