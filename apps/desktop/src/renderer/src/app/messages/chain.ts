/**
 * The words of the workspace: the chain of enhancements, what each one lets a
 * person decide, and where the video leaves it.
 */
import type { JobStepKind, OutputSettings, RestoreStep } from '@contracts';
import { formatRate } from '../../media/format';

/** The fixes a clean-up step is made of: every part of the step that can be switched on. */
type ModeKey = Exclude<
  {
    [Mode in keyof RestoreStep]: RestoreStep[Mode] extends { enabled: boolean } ? Mode : never;
  }[keyof RestoreStep],
  undefined
>;

export const chain = {
  chain: {
    title: 'Enhancements',
    count: (count: number) => `${String(count)} enhancement${count === 1 ? '' : 's'}`,
    source: 'Your video',
    add: 'Add enhancement',
    empty: 'Nothing is done to the video yet.',
    moveUp: 'Move earlier',
    moveDown: 'Move later',
    remove: 'Remove',
  },

  step: {
    name: {
      restore: 'Clean up picture',
      upscale: 'Increase resolution',
      interpolate: 'Smooth motion',
    } satisfies Record<JobStepKind, string>,
    whatItDoes: {
      restore: 'Remove noise, flicker and banding, sharpen, improve faces',
      upscale: 'Make the picture bigger and sharper',
      interpolate: 'Add frames so movement looks more fluid',
    } satisfies Record<JobStepKind, string>,
    nothingOn: 'Nothing switched on yet',
    more: (count: number) => `+${String(count)} more`,
    bigger: (scale: number) => `${String(scale)}× bigger`,
    sizeByModel: 'Size set by the model',
    tiled: 'Processed in tiles',
    moreFrames: (multiplier: number) => `${String(multiplier)}× more frames`,
  },

  restore: {
    fix: {
      denoiseML: 'Remove noise',
      temporal: 'Reduce flicker',
      deband: 'Smooth color banding',
      spatial: 'Soften leftover noise',
      sharpen: 'Sharpen',
      grain: 'Add film grain',
      faces: 'Improve faces',
    } satisfies Record<ModeKey, string>,
    fixHint: {
      denoiseML: 'Clears grain and speckle from the picture',
      temporal: 'Calms noise that shimmers between frames',
      deband: 'Softens the visible steps in skies and gradients',
      spatial: 'A gentle second pass that catches what the first missed',
      sharpen: 'Makes edges and details crisper',
      grain: 'Adds texture back so a cleaned picture feels natural',
      faces: 'Restores faces that look blurry or pixelated',
    } satisfies Record<ModeKey, string>,
    noiseModel: 'AI model',
    noiseModelHint: 'The model that removes noise',
    noiseLevel: 'Noise level',
    noiseLevelHint: 'How noisy the video is, from 1 to 100',
    radius: 'Banding radius',
    radiusHint: 'How far around each pixel to look',
    brightnessThreshold: 'Brightness threshold',
    colorThreshold: 'Color threshold',
    motionThreshold: 'Motion threshold',
    motionThresholdHint: 'Higher forgives more movement',
    blockSize: 'Block size',
    strength: 'Strength',
    seed: 'Grain seed',
    seedHint: 'Changes the pattern of the grain',
    fidelity: 'Face fidelity',
    fidelityHint: 'Higher keeps the face as it was; lower lets the AI redraw it',
    maxFaces: 'Max faces per frame',
    advancedEmpty: 'Switch on a fix above to see its fine settings.',
  },

  upscale: {
    model: 'AI model',
    modelHint: 'Each model enlarges the picture by its own factor',
    sizeByModel: 'Size set by the model',
    makesIt: (size: string) => `Makes it ${size}`,
    tiling: 'Process in tiles',
    tilingHint: 'Cuts each frame into pieces so a weaker graphics card copes. Slower.',
    tileSize: 'Tile size',
    tileSizeAuto: 'Automatic (512)',
  },

  interpolate: {
    smoothness: 'Smoothness',
    smoothnessHint: 'More frames per second means more fluid movement and a bigger file',
    frames: (multiplier: number, fps: number | null) =>
      fps === null
        ? `${String(multiplier)}×`
        : `${String(multiplier)}× · ${formatRate(fps * multiplier)} fps`,
    model: 'AI model',
    sceneDetection: 'Detect scene cuts',
    sceneDetectionHint: 'Stops frames from being blended across a cut',
    sceneThreshold: 'Cut sensitivity',
  },

  result: {
    title: 'Result',
    format: 'Format',
    saveTo: 'Save to',
    change: 'Change…',
    openFolder: 'Open folder',
    formats: { mkv: 'MKV', mp4: 'MP4', webm: 'WebM' } satisfies Record<
      OutputSettings['container'],
      string
    >,
    formatHint: {
      mkv: 'Best quality. Keeps everything. Recommended.',
      mp4: 'Plays on most phones and TVs.',
      webm: 'For websites.',
    } satisfies Record<OutputSettings['container'], string>,
    encoding: 'Video encoding',
    codecs: { auto: 'Automatic', hevc: 'HEVC (H.265)', h264: 'H.264', av1: 'AV1' } satisfies Record<
      OutputSettings['videoCodec'],
      string
    >,
    codecHint: {
      auto: 'The app picks the best one for this format',
      hevc: 'Great quality for the file size. Newer TVs and phones',
      h264: 'Plays everywhere. Bigger files',
      av1: 'Smallest files. Slower to make',
    } satisfies Record<OutputSettings['videoCodec'], string>,
    webmCodecs: 'AV1 · VP9',
    quality: 'Quality',
    qualityHint: 'Lower is better and bigger. 18 is a good balance.',
    hardware: 'Use the graphics card to encode',
    hardwareHint: 'Much faster. Turn it off if the result does not play properly.',
  },

  submit: {
    add: 'Add to queue',
    added: 'Added',
    failed: 'Not added',
    needsVideo: 'Open a video first',
    needsStep: 'Add at least one enhancement',
    needsFix: 'Switch on at least one fix',
  },
} as const;
