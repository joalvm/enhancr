import type { FrameRange } from '@contracts';

/** How long a preview runs: enough to judge motion and detail, short enough to wait for. */
const PREVIEW_SECONDS = 2.5;

/**
 * The stretch a preview renders from a frame: as long as the preview runs,
 * pulled back from the end of the video so it is never cut short. Null for a
 * video too short to preview.
 */
export function previewRange(frame: number, total: number, fps: number): FrameRange | null {
  const length = Math.max(2, Math.round(fps * PREVIEW_SECONDS));

  if (total < 2) {
    return null;
  }

  const start = Math.max(0, Math.min(Math.round(frame), total - length));

  return { start, end: Math.min(total, start + length) };
}

/** Where a range sits on the timeline, as shares of the whole video. */
export function rangeShare(range: FrameRange, total: number): { from: number; to: number } {
  return { from: range.start / total, to: range.end / total };
}
