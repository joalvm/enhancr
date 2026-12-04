import type { RefCallback } from 'react';
import { createContext } from 'react';

/** The one video on the stage and how to move through it. */
export type Player = {
  /** Takes the video element for as long as it is on screen. */
  attach: RefCallback<HTMLVideoElement>;
  playing: boolean;
  /** Where the playhead is, in seconds. */
  time: number;
  /** How long the video is, in seconds; 0 until it is known. */
  duration: number;
  /** True when the window's decoder gave up on the file; the pipeline may still read it. */
  failed: boolean;
  toggle: () => void;
  step: (frames: number) => void;
  seek: (progress: number) => void;
  /** Moves the playhead to a time, in seconds. */
  seekTo: (seconds: number) => void;
};

export const PlayerContext = createContext<Player | null>(null);
