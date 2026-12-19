import {
  defaultAppSettings,
  type InterpolateStep,
  type JobSpec,
  type JobStep,
  type ModelInfo,
  type RestoreStep,
  type UpscaleStep,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import { NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import {
  newDeband,
  newDenoise,
  newGrain,
  newSharpen,
  newSpatial,
  newTemporal,
} from '../../../src/renderer/features/workspace/lib/steps';
import { stepSummary, upscaleEffect } from '../../../src/renderer/features/workspace/lib/summary';
import { recipeOf } from '../../../src/renderer/shell/job-summary';

const SD = { width: 854, height: 480, fps: 24, frames: 1422 };

function modelOf(scale: number | null): ModelInfo {
  return {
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
  };
}

const upscale = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'upscale',
  model: 'x2',
  tiling: false,
  numStreams: 4,
} satisfies UpscaleStep;

/** The same step asking for 4K, as every upscale saved from now on does. */
const FOUR = { ...upscale, size: 2160 } satisfies UpscaleStep;

const interpolate = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'interpolate',
  model: 'rife-4.10',
  multiplier: 2,
  sceneDetection: false,
  sceneThreshold: 0.2,
  numStreams: 4,
} satisfies InterpolateStep;

/** A clean-up as old chains saved it, model `dpir`, with the fixes given their values. */
function cleanup(fixes: Partial<RestoreStep>): RestoreStep {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    kind: 'restore',
    model: 'dpir',
    numStreams: 4,
    deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
    temporal: { enabled: false, thsad: 400, blockSize: 16 },
    denoiseML: { enabled: true, sigma: 15 },
    spatial: { enabled: false, sigma: 2, blockSize: 16 },
    sharpen: { enabled: false, strength: 0.4 },
    grain: { enabled: false, strength: 4, seed: 1 },
    ...fixes,
  };
}

describe('what a step does, in one line', () => {
  it('names the fixes that are switched on, in the order they are listed', () => {
    expect(stepSummary(cleanup({ sharpen: { enabled: true, strength: 0.4 } }), undefined)).toBe(
      'Remove noise · Sharpen',
    );
  });

  it('says so when a clean-up step has nothing switched on', () => {
    expect(stepSummary(cleanup({ denoiseML: { enabled: false, sigma: 15 } }), undefined)).toBe(
      'Nothing switched on yet',
    );
  });

  it('lists them the way the step lists its fixes, not the way the video meets them', () => {
    expect(
      stepSummary(cleanup({ temporal: { enabled: true, thsad: 400, blockSize: 16 } }), undefined),
    ).toBe('Remove noise · Reduce flicker');
  });

  it('counts the fixes beyond the second instead of letting the line run off', () => {
    const step = cleanup({
      temporal: { enabled: true, thsad: 400, blockSize: 16 },
      sharpen: { enabled: true, strength: 0.4 },
    });

    expect(stepSummary(step, undefined)).toBe('Remove noise · Reduce flicker · +1 more');
  });

  it('says how much bigger the picture gets, and when it is worked on in tiles', () => {
    expect(stepSummary(upscale, modelOf(2))).toBe('2× bigger');
    expect(stepSummary({ ...upscale, tiling: true }, modelOf(2))).toBe('2× bigger · in tiles');
  });

  it('leaves the size to the model when the catalog does not give one', () => {
    expect(stepSummary(upscale, modelOf(null))).toBe('Size set by the model');
    expect(stepSummary(upscale, undefined)).toBe('Size set by the model');
  });

  it('says the size the picture is asked for, whichever model does it', () => {
    expect(stepSummary(FOUR, modelOf(2))).toBe('Makes it 4K');
    expect(stepSummary({ ...FOUR, tiling: true }, modelOf(4))).toBe('Makes it 4K · in tiles');
  });

  it('says whether a smooth-motion step keeps scene cuts apart', () => {
    expect(stepSummary(interpolate, undefined)).toBe('Scene cuts not detected');
    expect(stepSummary({ ...interpolate, sceneDetection: true }, undefined)).toBe(
      'Keeps scene cuts',
    );
  });

  it('says the option by name, with the strength a person tunes when there is one', () => {
    expect(stepSummary(newDeband(), undefined)).toBe('Smooth color banding');
    expect(stepSummary(newTemporal(), undefined)).toBe('Reduce flicker');
    expect(stepSummary(newSpatial(), undefined)).toBe('Smooth leftover noise');
    expect(stepSummary(newDenoise('dpir', defaultAppSettings), undefined)).toBe(
      'Remove noise · Strength 15',
    );
    expect(stepSummary(newSharpen(), undefined)).toBe('Sharpen · Strength 40%');
    expect(stepSummary(newGrain(), undefined)).toBe('Add film grain · Strength 4');

    // The strength said is the one the step carries, not the one it starts from.
    expect(stepSummary({ ...newGrain(), strength: 9 }, undefined)).toBe(
      'Add film grain · Strength 9',
    );
    expect(stepSummary({ ...newSharpen(), strength: 0.55 }, undefined)).toBe(
      'Sharpen · Strength 55%',
    );
    expect(stepSummary({ ...newDenoise('dpir', defaultAppSettings), sigma: 30 }, undefined)).toBe(
      'Remove noise · Strength 30',
    );
  });
});

describe('what a resolution model does to the video on the stage', () => {
  it('says the size the picture becomes, for a step that goes by the model', () => {
    expect(upscaleEffect(upscale, SD, modelOf(2))).toBe('Makes it 1708×960');
  });

  it('says only how much bigger while the video has not been read', () => {
    expect(upscaleEffect(upscale, NO_FACTS, modelOf(2))).toBe('2× bigger');
  });

  it('leaves the size to a model nobody knows it for', () => {
    expect(upscaleEffect(upscale, SD, modelOf(null))).toBe('Size set by the model');
  });

  it('says how many passes a model needs to reach the size asked', () => {
    const hd = { ...SD, width: 1920, height: 1080 };
    const dvd = { ...SD, width: 720, height: 576 };

    expect(upscaleEffect(FOUR, hd, modelOf(2))).toBe('In one pass');
    expect(upscaleEffect(FOUR, SD, modelOf(2))).toBe('In two passes');
    expect(upscaleEffect(FOUR, dvd, modelOf(4))).toBe('In one pass');
    expect(upscaleEffect(FOUR, SD, modelOf(4))).toBe('In two passes');
  });

  it('says nothing about passes before the video has been read, or for a model of unknown factor', () => {
    expect(upscaleEffect(FOUR, NO_FACTS, modelOf(2))).toBeUndefined();
    expect(upscaleEffect(FOUR, SD, modelOf(null))).toBeUndefined();
  });
});

describe('a whole job on one short line', () => {
  const spec: JobSpec = {
    id: '00000000-0000-4000-8000-00000000000a',
    inputPath: 'C:/v/clip.mp4',
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    steps: [FOUR, interpolate],
    createdAt: 1,
  };

  it('names an upscale by the size it asks for, and by its model when it goes by the model', () => {
    expect(recipeOf(spec, [modelOf(2)])).toBe('4K · ×2 fps');
    expect(recipeOf({ ...spec, steps: [upscale, interpolate] }, [modelOf(2)])).toBe('2× · ×2 fps');
  });

  it('names a standalone option by what it is', () => {
    const steps = [newDeband(), newGrain()] satisfies JobStep[];

    expect(recipeOf({ ...spec, steps }, [])).toBe('Smooth color banding · Add film grain');
  });
});
