import { type RefCallback, useCallback, useEffect, useRef, useState } from 'react';
import type { Player } from './player-context';

/** Frames per second assumed for stepping when the video does not declare one. */
const ASSUMED_FPS = 24;

/** Length of the video once it declares a usable one; 0 until then. */
function lengthOf(video: HTMLVideoElement): number {
  return Number.isFinite(video.duration) ? video.duration : 0;
}

/**
 * Moves through one video: play, pause, step by frames, seek. The clock is
 * read on every animation frame while playing, so the playhead is smooth
 * where `timeupdate` alone would jump four times a second.
 */
export function useVideoPlayer(fps: number | null, source: string | null): Player {
  const element = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  // Owns the element for as long as it is mounted. Another video is another element — the stage
  // keys it by its path — so it always starts from its first frame.
  const attach = useCallback<RefCallback<HTMLVideoElement>>((video) => {
    if (video === null) {
      element.current = null;

      return undefined;
    }

    element.current = video;
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setFailed(false);

    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setTime(video.currentTime);
    };
    const onLength = () => setDuration(lengthOf(video));
    const onTime = () => setTime(video.currentTime);
    const onReady = () => setFailed(false);
    const onError = () => setFailed(true);

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onPause);
    video.addEventListener('durationchange', onLength);
    video.addEventListener('loadedmetadata', onLength);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
    onLength();

    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onPause);
      video.removeEventListener('durationchange', onLength);
      video.removeEventListener('loadedmetadata', onLength);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
      element.current = null;
    };
  }, []);

  // A video the window could not show says nothing about the next one: it gets its own element and its own chance.
  useEffect(() => {
    void source;
    setFailed(false);
  }, [source]);

  useEffect(() => {
    if (!playing) {
      return undefined;
    }

    let frame = 0;

    // Owns the clock while the video plays, and only then.
    const tick = () => {
      setTime(element.current?.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const toggle = useCallback(() => {
    const video = element.current;

    if (video === null) {
      return;
    }

    if (video.paused) {
      void video.play().catch(() => setPlaying(false)); // refused: nothing to play yet
    } else {
      video.pause();
    }
  }, []);

  const step = useCallback(
    (frames: number) => {
      const video = element.current;

      if (video === null) {
        return;
      }

      video.pause();
      const next = Math.min(
        Math.max(video.currentTime + frames / (fps ?? ASSUMED_FPS), 0),
        video.duration || 0,
      );
      video.currentTime = Number.isFinite(next) ? next : 0;
      setTime(video.currentTime);
    },
    [fps],
  );

  const seek = useCallback((progress: number) => {
    const video = element.current;

    if (video === null) {
      return;
    }

    // Seeking does not stop a playing video; it only moves it.
    video.currentTime = progress * (video.duration || 0);

    if (video.paused) {
      setTime(video.currentTime);
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const video = element.current;

    if (video === null || !Number.isFinite(seconds)) {
      return;
    }

    video.currentTime = Math.max(0, seconds);
    setTime(video.currentTime);
  }, []);

  return { attach, playing, time, duration, failed, toggle, step, seek, seekTo };
}
