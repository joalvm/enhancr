import type { Clip } from './project.js';

/** Where a timeline frame lands: the clip it falls on and the frame of its source it shows. */
export type ClipFrame = { index: number; sourceFrame: number };

/** The timeline frame each clip starts on: the track is magnetic, so no clip leaves a gap. */
export function clipStarts(clips: readonly Clip[]): number[] {
  let at = 0;

  return clips.map((clip) => {
    const start = at;
    at += clip.sourceEnd - clip.sourceStart;

    return start;
  });
}

/** How many frames the timeline holds: the frames of its clips counted together. */
export function timelineFrames(clips: readonly Clip[]): number {
  return clips.reduce((total, clip) => total + clip.sourceEnd - clip.sourceStart, 0);
}

/**
 * The clip a timeline frame falls on and the frame of its source it shows; null off the timeline.
 * Mirrored in Python (`render/timeline.py`) and checked against the same fixed cases.
 */
export function atFrame(clips: readonly Clip[], frame: number): ClipFrame | null {
  if (frame < 0) {
    return null;
  }

  let at = frame;

  for (const [index, clip] of clips.entries()) {
    const length = clip.sourceEnd - clip.sourceStart;

    if (at < length) {
      return { index, sourceFrame: clip.sourceStart + at };
    }

    at -= length;
  }

  return null;
}
