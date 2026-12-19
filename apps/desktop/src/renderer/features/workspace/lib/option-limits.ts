import type { JobStep, OptionKind } from '@contracts';
import type { Facts } from './facts';
import { type RateLimit, rateAllowed, rateLimit } from './frame-rate';
import type { OptionSeed } from './option-list';
import { type SizeLimit, sizeAllowed, sizeLimit } from './output-size';
import { prospectOf } from './steps';

/** Why an option cannot be turned on for this video: the video needs nothing of it, or no model can run it. */
export type OptionLimit = 'needsModel' | SizeLimit | RateLimit;

/** Why an option has nothing to offer the video on the stage; null while it can be turned on. */
export function refusalOf(kind: OptionKind, before: Facts): SizeLimit | RateLimit | null {
  if (kind === 'upscale') {
    return sizeLimit(before);
  }

  return kind === 'interpolate' ? rateLimit(before) : null;
}

/** Whether the step asks for more size or speed than the clip going into it allows. */
function asksTooMuch(step: JobStep, before: Facts): boolean {
  if (step.kind === 'upscale' && step.size !== undefined) {
    return sizeAllowed(before.width, before.height, step.size) === false;
  }

  return step.kind === 'interpolate' && rateAllowed(before.fps, step.multiplier) === false;
}

/**
 * The first step that would take the picture past 4K or the motion past 60 frames a
 * second; null while they all fit. A step that asks nothing of the kind — an upscale
 * saved before sizes existed — is not judged here.
 */
export function beyondLimit(seen: readonly Facts[], steps: readonly JobStep[]): string | null {
  for (const [index, step] of steps.entries()) {
    const before = seen[index];

    if (before !== undefined && asksTooMuch(step, before)) {
      return step.id;
    }
  }

  return null;
}

/**
 * Why a row cannot turn its option on, in the order a person meets it: what the video
 * asks of the kind, then whether any model can run it — the one rule `toggleOption`
 * already turns on by. Null while the option serves, and without a read video only a
 * missing model blocks: sizes and rates are not known yet.
 */
export function optionLimit(kind: OptionKind, seed: OptionSeed): OptionLimit | null {
  const byVideo = refusalOf(kind, seed.before);

  if (byVideo !== null) {
    return byVideo;
  }

  return prospectOf(kind, seed.catalog, seed.settings, seed.before) === undefined
    ? 'needsModel'
    : null;
}
