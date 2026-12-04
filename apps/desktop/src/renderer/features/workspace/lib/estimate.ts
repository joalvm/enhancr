import type { OutputSettings } from '@contracts';
import type { Facts } from './stages';

/** Bits each pixel of each frame costs at quality 18, by codec — rough, as estimates are. */
const BITS_PER_PIXEL: Record<OutputSettings['videoCodec'], number> = {
  auto: 0.06,
  hevc: 0.06,
  h264: 0.1,
  av1: 0.045,
};

/** Every 6 steps of quality halves or doubles the size. */
const QUALITY_STEP = 6;

/** About how many bytes the result will take; null until its size, rate and length are known. */
export function sizeEstimate(facts: Facts, output: OutputSettings): number | null {
  const { width, height, frames } = facts;

  if (width === null || height === null || frames === null) {
    return null;
  }

  const bits = BITS_PER_PIXEL[output.videoCodec] * 2 ** ((18 - output.quality) / QUALITY_STEP);

  return (width * height * frames * bits) / 8;
}

/** About how many minutes this machine takes; null until it has finished a job to judge from. */
export function minutesEstimate(facts: Facts, framesPerSecond: number | null): number | null {
  if (facts.frames === null || framesPerSecond === null || framesPerSecond <= 0) {
    return null;
  }

  return facts.frames / framesPerSecond / 60;
}
