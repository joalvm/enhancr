import {
  defaultAppSettings,
  type ModelCategory,
  type ModelInfo,
  type OptionKind,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import {
  firstModel,
  newDeband,
  newDenoise,
  newGrain,
  newInterpolate,
  newSharpen,
  newSpatial,
  newTemporal,
  newUpscale,
  prospectOf,
} from '../../../src/renderer/features/workspace/lib/steps';

function modelOf(
  id: string,
  category: ModelCategory,
  scale: number | null,
  installed = true,
  recommended = false,
): ModelInfo {
  return {
    id,
    name: id,
    category,
    use: null,
    recommended,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed,
    sizeMb: 1,
  };
}

const CATALOG = [
  modelOf('anime-2x', 'upscale', 2),
  modelOf('anime-4x', 'upscale', 4, false),
  modelOf('rife', 'interpolate', null),
  modelOf('drunet', 'restore', null),
];

const HD = { width: 1920, height: 1080, fps: 24, frames: 1440 };

describe('the step each option starts from', () => {
  it('is a loose step of its kind, with the everyday values', () => {
    expect(newDeband()).toMatchObject({ kind: 'deband', range: 15, y: 64, cb: 64, cr: 64 });
    expect(newTemporal()).toMatchObject({ kind: 'temporal', thsad: 400, blockSize: 16 });
    expect(newSpatial()).toMatchObject({ kind: 'spatial', sigma: 2, blockSize: 16 });
    expect(newSharpen()).toMatchObject({ kind: 'sharpen', strength: 0.4 });
    expect(newGrain()).toMatchObject({ kind: 'grain', strength: 4, seed: 1 });
    expect(newDenoise('drunet', defaultAppSettings)).toMatchObject({
      kind: 'denoise',
      model: 'drunet',
      sigma: 15,
      numStreams: 4,
    });
    expect(newUpscale('anime-2x', defaultAppSettings, 2160)).toMatchObject({
      kind: 'upscale',
      model: 'anime-2x',
      size: 2160,
    });
    expect(newInterpolate('rife', defaultAppSettings)).toMatchObject({
      kind: 'interpolate',
      multiplier: 2,
      sceneDetection: true,
    });
  });

  it('gives every step its own id', () => {
    const steps = [
      newDeband(),
      newTemporal(),
      newDenoise('drunet', defaultAppSettings),
      newSpatial(),
      newSharpen(),
      newGrain(),
    ];

    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
  });

  it('follows for an upscale from the video it lands on, at the nearest standard size', () => {
    const at = (facts: Facts) => prospectOf('upscale', CATALOG, defaultAppSettings, facts);

    expect(at(HD)).toMatchObject({ kind: 'upscale', model: 'anime-2x', size: 2160 });
    expect(at({ ...HD, width: 1280, height: 720 })).toMatchObject({ size: 1440 });
    expect(at(NO_FACTS)).toMatchObject({ size: 2160 });
  });

  it('is nothing for a kind whose model the catalog does not list', () => {
    expect(prospectOf('upscale', null, defaultAppSettings, HD)).toBeUndefined();
    expect(prospectOf('interpolate', null, defaultAppSettings, HD)).toBeUndefined();
    expect(prospectOf('denoise', [], defaultAppSettings, HD)).toBeUndefined();
  });

  it('picks the denoiser the catalog offers', () => {
    expect(prospectOf('denoise', CATALOG, defaultAppSettings, HD)).toMatchObject({
      kind: 'denoise',
      model: 'drunet',
    });
  });

  it('picks the interpolator the catalog offers', () => {
    expect(prospectOf('interpolate', CATALOG, defaultAppSettings, HD)).toMatchObject({
      kind: 'interpolate',
      model: 'rife',
    });
  });

  it('is a step of its own kind for the options that need no model', () => {
    const at = (kind: OptionKind) => prospectOf(kind, null, defaultAppSettings, HD);

    expect(at('deband')).toMatchObject({ kind: 'deband', range: 15 });
    expect(at('temporal')).toMatchObject({ kind: 'temporal', thsad: 400 });
    expect(at('spatial')).toMatchObject({ kind: 'spatial', sigma: 2 });
    expect(at('sharpen')).toMatchObject({ kind: 'sharpen', strength: 0.4 });
    expect(at('grain')).toMatchObject({ kind: 'grain', strength: 4 });
  });
});

describe('the model a new enhancement starts with', () => {
  it('is the first recommended one that is installed', () => {
    const best = modelOf('best', 'upscale', 4, true, true);
    const missing = modelOf('missing-best', 'upscale', 4, false, true);

    expect(firstModel([modelOf('old-2x', 'upscale', 2), best, missing], 'upscale')?.id).toBe(
      'best',
    );
  });

  it('prefers one that is installed and says its scale', () => {
    expect(firstModel(CATALOG, 'upscale')?.id).toBe('anime-2x');
  });

  it('takes any installed one when none says its scale', () => {
    expect(firstModel(CATALOG, 'interpolate')?.id).toBe('rife');
  });

  it('falls back to the first listed when none is installed', () => {
    expect(firstModel([modelOf('gone', 'upscale', 2, false)], 'upscale')?.id).toBe('gone');
  });

  it('is nothing without a catalog, or without a model of the kind', () => {
    expect(firstModel(null, 'upscale')).toBeUndefined();
    expect(firstModel(CATALOG, 'restore')?.id).toBe('drunet');
  });
});
