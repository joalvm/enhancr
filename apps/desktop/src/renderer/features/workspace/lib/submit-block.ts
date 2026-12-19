import type { JobStep, VideoProbe } from '@contracts';
import { beyondLimit } from './option-limits';
import { stages } from './stages';

/** What keeps a chain from being queued, in the order a person meets it. */
export type SubmitBlock = 'needsVideo' | 'needsStep' | 'needsSize';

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

  // Without a catalog the stages still say where a step with a size or a factor leaves the clip.
  const seen = stages(probe, steps, null);

  return beyondLimit(seen, steps) === null ? null : 'needsSize';
}
