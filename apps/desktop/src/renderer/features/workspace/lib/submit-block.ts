import type { JobStep, VideoProbe } from '@contracts';
import type { Facts } from './facts';
import { rateAllowed } from './frame-rate';
import { sizeAllowed } from './output-size';
import { stages } from './stages';
import { hasWork, onSteps } from './steps';

/** What keeps a chain from being queued, in the order a person meets it. */
export type SubmitBlock = 'needsVideo' | 'needsStep' | 'needsOn' | 'needsFix' | 'needsSize';

/** Whether the step asks for more size or speed than the clip going into it allows. */
function asksTooMuch(step: JobStep, before: Facts): boolean {
  if (step.kind === 'upscale' && step.size !== undefined) {
    return sizeAllowed(before.width, before.height, step.size) === false;
  }

  return step.kind === 'interpolate' && rateAllowed(before.fps, step.multiplier) === false;
}

/**
 * The first switched-on step that would take the picture past 4K or the motion past 60 frames a
 * second; null while they all fit. A step that asks nothing of the kind — a clean-up, or an
 * upscale saved without a size — is not judged here.
 */
export function beyondLimit(
  seen: readonly Facts[],
  steps: readonly JobStep[],
  off: readonly string[],
): string | null {
  for (const [index, step] of steps.entries()) {
    const before = seen[index];

    if (before !== undefined && !off.includes(step.id) && asksTooMuch(step, before)) {
      return step.id;
    }
  }

  return null;
}

/** What keeps the chain from being queued, judged against the video as the backend read it. */
export function blockOfVideo(
  probe: VideoProbe | null,
  steps: readonly JobStep[],
  off: readonly string[],
  hasVideo: boolean,
): SubmitBlock | null {
  if (!hasVideo) {
    return 'needsVideo';
  }

  if (steps.length === 0) {
    return 'needsStep';
  }

  const on = onSteps(steps, off);

  if (on.length === 0) {
    return 'needsOn';
  }

  if (!on.every(hasWork)) {
    return 'needsFix';
  }

  // Without a catalog the stages still say where a step with a size or a factor leaves the clip.
  const seen = stages(probe, steps, null, off);

  return beyondLimit(seen, steps, off) === null ? null : 'needsSize';
}
