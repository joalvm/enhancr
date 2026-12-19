import type { JobStep, VideoProbe } from '@contracts';
import type { Facts } from './facts';
import { rateAllowed } from './frame-rate';
import { sizeAllowed } from './output-size';
import { stages } from './stages';
import { hasWork } from './steps';

/** What keeps a chain from being queued, in the order a person meets it. */
export type SubmitBlock = 'needsVideo' | 'needsStep' | 'needsFix' | 'needsSize';

/** Whether the step asks for more size or speed than the clip going into it allows. */
function asksTooMuch(step: JobStep, before: Facts): boolean {
  if (step.kind === 'upscale' && step.size !== undefined) {
    return sizeAllowed(before.width, before.height, step.size) === false;
  }

  return step.kind === 'interpolate' && rateAllowed(before.fps, step.multiplier) === false;
}

/**
 * The first step that would take the picture past 4K or the motion past 60 frames a
 * second; null while they all fit. A step that asks nothing of the kind — a clean-up,
 * or an upscale saved before sizes existed — is not judged here.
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

/** What keeps the chain from being queued, judged against the video as the backend read it. */
export function blockOfVideo(
  probe: VideoProbe | null,
  steps: readonly JobStep[],
  hasVideo: boolean,
): SubmitBlock | null {
  if (!hasVideo) {
    return 'needsVideo';
  }

  if (steps.length === 0) {
    return 'needsStep';
  }

  // Only the legacy clean-up can hold a fix that is switched off; a chain of options always works.
  if (!steps.every(hasWork)) {
    return 'needsFix';
  }

  // Without a catalog the stages still say where a step with a size or a factor leaves the clip.
  const seen = stages(probe, steps, null);

  return beyondLimit(seen, steps) === null ? null : 'needsSize';
}
