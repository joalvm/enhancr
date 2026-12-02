/** The words of the stage: the empty viewer, its transport, and how a clip's facts read. */

export const viewer = {
  viewer: {
    drop: 'Drop a video here',
    dropHint: 'Any format, size or frame rate',
    browse: 'Browse for a video',
    change: 'Change video',
    play: 'Play (Space)',
    pause: 'Pause (Space)',
    stepBack: 'Previous frame (←)',
    stepForward: 'Next frame (→)',
    seek: 'Seek',
    frameOf: (frame: string, total: string) => `${frame} / ${total} frames`,
    probeFailed: 'The video could not be read',
    previewUnavailable: 'This video cannot be previewed here',
    previewHint: 'It can still be processed — add an enhancement and queue it',
  },

  facts: {
    unknown: '—',
    audio: (count: number) => (count === 1 ? 'sound' : `${String(count)} audio tracks`),
    subtitles: (count: number) => (count === 1 ? 'subtitles' : `${String(count)} subtitle tracks`),
    noAudio: 'no sound',
  },
} as const;
