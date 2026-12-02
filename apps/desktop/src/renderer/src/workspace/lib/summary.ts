import type { JobSpec, JobStep, ModelInfo, RestoreStep, UpscaleStep } from '@contracts';
import { msg } from '../../app/messages';
import { after, dimensionsOf, type Facts } from './stages';
import { RESTORE_MODES, type RestoreMode, SHOWN_FIXES } from './steps';

/** The restore modes that are on, in the order the video goes through them. */
export function restoreModes(step: RestoreStep): RestoreMode[] {
  return RESTORE_MODES.filter((mode) => step[mode].enabled);
}

/** The catalog entry a step names, or undefined for one the backend does not list. */
export function modelFor(
  step: JobStep,
  catalog: readonly ModelInfo[] | null,
): ModelInfo | undefined {
  return step.model ? catalog?.find((model) => model.id === step.model) : undefined;
}

/** How much bigger the picture gets; the model decides when the catalog does not say. */
function sizeOf(scale: number | null): string {
  return scale === null ? msg.step.sizeByModel : msg.step.bigger(scale);
}

/** What a resolution model does to the picture coming into the step, for the menu to say under its name. */
export function upscaleEffect(step: UpscaleStep, before: Facts, model: ModelInfo): string {
  if (model.scale === null) {
    return msg.step.sizeByModel;
  }

  const size = dimensionsOf(after(step, before, model));

  return size === null ? msg.step.bigger(model.scale) : msg.upscale.makesIt(size);
}

/** How many fixes a line names before it counts the rest: it has to fit beside what the step changes. */
const NAMED = 2;
const SEPARATOR = ' · ';

function listed(names: readonly string[]): string {
  if (names.length <= NAMED) {
    return names.join(SEPARATOR);
  }

  return `${names.slice(0, NAMED).join(SEPARATOR)}${SEPARATOR}${msg.step.more(names.length - NAMED)}`;
}

/** What a step does to the picture, in a person's words — the one line under its title. */
export function stepSummary(step: JobStep, model: ModelInfo | undefined): string {
  if (step.kind === 'restore') {
    const on = SHOWN_FIXES.filter((mode) => step[mode].enabled);

    return on.length === 0 ? msg.step.nothingOn : listed(on.map((mode) => msg.restore.fix[mode]));
  }

  if (step.kind === 'upscale') {
    const size = sizeOf(model?.scale ?? null);

    return step.tiling ? `${size} · ${msg.step.tiled}` : size;
  }

  return msg.step.moreFrames(step.multiplier);
}

/** A whole job on one line: what happens to its video, step after step. */
export function jobSummary(spec: JobSpec, catalog: readonly ModelInfo[] | null): string {
  return spec.steps.map((step) => stepSummary(step, modelFor(step, catalog))).join('  ·  ');
}
