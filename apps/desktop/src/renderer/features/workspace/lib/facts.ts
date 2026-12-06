import type { VideoProbe } from '@contracts';
import { framesOf } from '../../../media/format';

/** What a clip is at one point of the chain; null is "not known", never a guess. */
export type Facts = {
  width: number | null;
  height: number | null;
  fps: number | null;
  frames: number | null;
};

/** No clip to describe yet. */
export const NO_FACTS: Facts = { width: null, height: null, fps: null, frames: null };

/** The video as the backend read it — or nothing, until it does. */
export function sourceFacts(probe: VideoProbe | null): Facts {
  if (probe === null) {
    return NO_FACTS;
  }

  return { width: probe.width, height: probe.height, fps: probe.fps, frames: framesOf(probe) };
}

/** A picture's width and height as one writes them — `854×480`; not known without both. */
export function dimensionsOf(picture: {
  width: number | null;
  height: number | null;
}): string | null {
  if (picture.width === null || picture.height === null) {
    return null;
  }

  return `${String(picture.width)}×${String(picture.height)}`;
}
