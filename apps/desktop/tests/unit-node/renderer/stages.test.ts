import type { InterpolateStep, ModelInfo, RestoreStep, UpscaleStep, VideoProbe } from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  dimensionsOf,
  NO_FACTS,
  sourceFacts,
} from '../../../src/renderer/features/workspace/lib/facts';
import {
  after,
  changedFacts,
  formatFacts,
  knownFacts,
  stages,
} from '../../../src/renderer/features/workspace/lib/stages';

const PROBE: VideoProbe = {
  path: 'C:/v/clip.mp4',
  width: 854,
  height: 480,
  fps: 24,
  fpsNum: 24,
  fpsDen: 1,
  durationSeconds: 59.25,
  frameCount: 1422,
  pixFmt: 'yuv420p',
  bitDepth: 8,
  sizeBytes: 12_900_000,
  streams: [],
};

const SD = { width: 854, height: 480, fps: 24, frames: 1422 };

const FRAMES = '1,422';

function upscaleOf(scale: number | null): { model: ModelInfo; step: UpscaleStep } {
  return {
    model: {
      id: 'x2',
      name: 'RealESRGAN v2 · anime video 2×',
      category: 'upscale',
      use: null,
      recommended: false,
      license: 'BSD-3',
      description: '',
      scale,
      engineReady: true,
      installed: true,
      sizeMb: 2.4,
    },
    step: {
      id: '11111111-1111-4111-8111-111111111111',
      kind: 'upscale',
      model: 'x2',
      tiling: false,
      numStreams: 4,
    },
  };
}

const smooth = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'interpolate',
  model: 'rife-4.10',
  multiplier: 2,
  sceneDetection: false,
  sceneThreshold: 0.2,
  numStreams: 4,
} satisfies InterpolateStep;

/** A clean-up as old chains saved it, nothing switched on. */
const cleanup: RestoreStep = {
  id: '33333333-3333-4333-8333-333333333333',
  kind: 'restore',
  model: 'drunet',
  numStreams: 4,
  deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
  temporal: { enabled: false, thsad: 400, blockSize: 16 },
  denoiseML: { enabled: false, sigma: 15 },
  spatial: { enabled: false, sigma: 2, blockSize: 16 },
  sharpen: { enabled: false, strength: 0.4 },
  grain: { enabled: false, strength: 4, seed: 1 },
};

describe('what the video is before anything is done to it', () => {
  it('is nothing until the backend has read it', () => {
    expect(sourceFacts(null)).toEqual(NO_FACTS);
  });

  it('is what the backend read, with the frame count it counted', () => {
    expect(sourceFacts(PROBE)).toEqual(SD);
  });

  it('counts the frames itself when the video does not say', () => {
    expect(sourceFacts({ ...PROBE, frameCount: null })).toEqual({ ...SD, frames: 1422 });
    expect(sourceFacts({ ...PROBE, frameCount: null, fps: null })).toEqual({
      ...SD,
      fps: null,
      frames: null,
    });
  });
});

describe('what leaves one enhancement', () => {
  it('is bigger after a resolution enhancement whose model says its factor', () => {
    const { model, step } = upscaleOf(2);

    expect(after(step, SD, model)).toEqual({ ...SD, width: 1708, height: 960 });
  });

  it('has no size after one whose model does not, rather than a guess', () => {
    const { model, step } = upscaleOf(4);

    expect(after(step, SD, { ...model, scale: null })).toEqual({
      ...SD,
      width: null,
      height: null,
    });
    expect(after(step, SD, undefined)).toEqual({ ...SD, width: null, height: null });
  });

  it('is the size a resolution enhancement asks for, whatever its model says', () => {
    const { model, step } = upscaleOf(2);
    const sized: UpscaleStep = { ...step, size: 1080 };
    const asked = { ...SD, width: 1922, height: 1080 };

    expect(after(sized, SD, model)).toEqual(asked);
    expect(after(sized, SD, undefined)).toEqual(asked);
  });

  it('has more frames after a smooth-motion enhancement', () => {
    expect(after(smooth, SD, undefined)).toEqual({ ...SD, fps: 48, frames: 2844 });
  });

  it('is the same after a clean-up', () => {
    expect(after(cleanup, SD, undefined)).toBe(SD);
  });

  it('keeps whatever was already not known', () => {
    expect(after(smooth, NO_FACTS, undefined)).toEqual(NO_FACTS);
    expect(after(smooth, { ...SD, fps: null }, undefined)).toEqual({
      ...SD,
      fps: null,
      frames: 2844,
    });
  });
});

describe('the chain as the video will live it', () => {
  it('hands what leaves one enhancement to the next', () => {
    const { model, step } = upscaleOf(2);

    expect(stages(PROBE, [step, smooth, cleanup], [model])).toEqual([
      SD,
      { ...SD, width: 1708, height: 960 },
      { width: 1708, height: 960, fps: 48, frames: 2844 },
      { width: 1708, height: 960, fps: 48, frames: 2844 },
    ]);
  });

  it('is only the video when the chain is empty', () => {
    expect(stages(PROBE, [], null)).toEqual([SD]);
  });

  it('says nothing about any stage while the video has not been read', () => {
    expect(stages(null, [smooth], null)).toEqual([NO_FACTS, NO_FACTS]);
  });
});

describe('saying what a clip is', () => {
  it('writes the size only when both sides are known', () => {
    expect(dimensionsOf(SD)).toBe('854×480');
    expect(dimensionsOf({ ...SD, width: null })).toBeNull();
  });

  it('writes every known fact and stands in for the rest', () => {
    expect(formatFacts(SD, '—')).toBe(`854×480 · 24 fps · ${FRAMES} frames`);
    expect(formatFacts({ ...SD, fps: null }, '—')).toBe(`854×480 · — · ${FRAMES} frames`);
  });

  it('leaves out what is not known when nothing stands in for it', () => {
    expect(formatFacts({ ...SD, frames: null, fps: null })).toBe('854×480');
    expect(formatFacts(NO_FACTS)).toBe('');
    expect(formatFacts(NO_FACTS, '—')).toBe('— · — · —');
  });

  it('knows whether anything at all is known', () => {
    expect(knownFacts(NO_FACTS)).toBe(false);
    expect(knownFacts({ ...NO_FACTS, fps: 24 })).toBe(true);
  });
});

describe('what one stage changes', () => {
  it('is only the facts that differ and are known after it', () => {
    const bigger = { ...SD, width: 1708, height: 960 };

    expect(changedFacts(SD, bigger)).toBe('1708×960');
    expect(changedFacts(bigger, { ...bigger, fps: 48, frames: 2844 })).toBe(
      '48 fps · 2,844 frames',
    );
  });

  it('is nothing after a stage that changes nothing, or loses what it knew', () => {
    expect(changedFacts(SD, SD)).toBeNull();
    expect(changedFacts(SD, { ...SD, width: null, height: null })).toBeNull();
  });

  it('writes a frame rate as people do', () => {
    const film = { ...SD, fps: 23.976 };

    expect(changedFacts({ ...SD, fps: 24 }, film)).toBe('23.976 fps');
    expect(changedFacts(SD, { ...SD, fps: 24000 / 1001 })).toBe('23.976 fps');
  });
});
