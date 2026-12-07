const LONGEST_BLOCK_SECONDS = 30;

/**
 * How long each block of a media is, in seconds, from the first: the first result arrives soon,
 * and the switches of source while playing stay rare.
 */
export const BLOCK_SECONDS = [2, 4, 8, 16, LONGEST_BLOCK_SECONDS] as const;

/** Frames rendered on each side of a block for the temporal models, and cut off afterwards. */
export const HANDLE_FRAMES = 2;

/**
 * The frame boundaries of a media's blocks: block `i` runs `[bounds[i], bounds[i + 1])`.
 * Mirrored in Python (`render/blocks.py`) and checked against the same fixed cases.
 */
export function blockLayout(frames: number, fpsNum: number, fpsDen: number): number[] {
  const bounds = [0];
  let start = 0;
  let index = 0;

  while (start < frames) {
    const seconds = BLOCK_SECONDS[index] ?? LONGEST_BLOCK_SECONDS;
    start = Math.min(frames, start + framesIn(seconds, fpsNum, fpsDen));
    bounds.push(start);
    index += 1;
  }

  return bounds;
}

/** Indices of the blocks a stretch `[start, end)` of the media touches, in order. */
export function blocksBetween(bounds: readonly number[], start: number, end: number): number[] {
  if (end <= start) {
    return [];
  }

  const wanted: number[] = [];

  for (const [index, to] of bounds.entries()) {
    const from = bounds[index - 1];

    if (from === undefined) {
      continue; // the first boundary only starts a block
    }

    if (from < end && to > start) {
      wanted.push(index - 1);
    }
  }

  return wanted;
}

/** Whole frames in `seconds` at the rate, to the nearest frame — in exact arithmetic. */
function framesIn(seconds: number, fpsNum: number, fpsDen: number): number {
  return Math.floor((2 * seconds * fpsNum + fpsDen) / (2 * fpsDen));
}
