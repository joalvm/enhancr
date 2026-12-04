import { type RefCallback, useCallback, useEffect, useRef } from 'react';
import type { Player } from './player-context';

/** How far the result may drift from the original while both play before it is pulled back. */
const DRIFT_SECONDS = 0.08;

/**
 * Keeps the preview's video on the original's clock: the same moment of the
 * film, playing and pausing with it. `offset` is where the preview starts in
 * the original, in seconds.
 */
export function useResultSync(player: Player, offset: number): RefCallback<HTMLVideoElement> {
  const video = useRef<HTMLVideoElement | null>(null);
  const { time, playing } = player;

  const attach = useCallback<RefCallback<HTMLVideoElement>>((element) => {
    video.current = element;
  }, []);

  useEffect(() => {
    const element = video.current;

    if (element === null) {
      return;
    }

    const target = Math.max(0, time - offset);
    const drift = Math.abs(element.currentTime - target);

    // Playing, small drift is left alone: seeking every frame would stutter.
    if (drift > (playing ? DRIFT_SECONDS : 0.001)) {
      element.currentTime = target;
    }
  }, [time, playing, offset]);

  useEffect(() => {
    const element = video.current;

    if (element === null) {
      return;
    }

    if (playing) {
      void element.play().catch(() => undefined); // not loaded yet: the next tick seeks it anyway
    } else {
      element.pause();
    }
  }, [playing]);

  return attach;
}
