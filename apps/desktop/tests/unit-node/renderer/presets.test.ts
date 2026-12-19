import { defaultAppSettings, type ModelInfo, type ModelUse } from '@contracts';
import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import { smoothest } from '../../../src/renderer/features/workspace/lib/frame-rate';
import { presetBlock, presetSteps } from '../../../src/renderer/features/workspace/lib/presets';

function model(
  id: string,
  category: ModelInfo['category'],
  use: ModelUse | null,
  scale: number | null,
): ModelInfo {
  return {
    id,
    name: id,
    category,
    use,
    recommended: true,
    license: 'BSD-3',
    description: '',
    scale,
    engineReady: false,
    installed: true,
    sizeMb: 1,
  };
}

const DENOISE = model('drunet', 'restore', 'colorVideo', null);
const LIVE_2X = model('live-2x', 'upscale', 'liveAction', 2);
const ANIME_2X = model('anime-2x', 'upscale', 'animation', 2);
const RIFE = model('rife', 'interpolate', null, null);
const CATALOG = [DENOISE, LIVE_2X, ANIME_2X, RIFE];

const SD: Facts = { width: 854, height: 480, fps: 23.976, frames: 1420 };
const UHD: Facts = { width: 3840, height: 2160, fps: 24, frames: 1440 };

function input(catalog: readonly ModelInfo[] | null, facts: Facts = SD) {
  return { catalog, settings: defaultAppSettings, facts };
}

const kindsOf = (facts: Facts, preset: 'vhs' | 'anime') =>
  presetSteps(preset, input(CATALOG, facts))?.map((step) => step.kind);

describe('a preset', () => {
  it('restores old video: calms flicker, cleans the noise, enlarges it, then smooths the motion', () => {
    const steps = presetSteps('vhs', input(CATALOG));

    expect(steps?.map((step) => step.kind)).toEqual([
      'temporal',
      'denoise',
      'upscale',
      'interpolate',
    ]);
    expect(steps?.[1]).toMatchObject({ kind: 'denoise', model: DENOISE.id, sigma: 15 });
    expect(steps?.[2]).toMatchObject({ model: LIVE_2X.id, size: 1080 });
    expect(steps?.[3]).toMatchObject({ model: RIFE.id, multiplier: 2, sceneDetection: true });
  });

  it('enlarges to 4K with a single step, whatever the model', () => {
    const four = model('live-4x', 'upscale', 'liveAction', 4);

    expect(presetSteps('uhd', input(CATALOG))).toEqual([
      expect.objectContaining({ kind: 'upscale', model: LIVE_2X.id, size: 2160 }),
    ]);
    expect(presetSteps('uhd', input([...CATALOG, four]))).toEqual([
      expect.objectContaining({ kind: 'upscale', model: four.id }),
    ]);
  });

  it('cleans anime with banding smoothed and enlarges it with an anime model', () => {
    const steps = presetSteps('anime', input(CATALOG));

    expect(steps?.map((step) => step.kind)).toEqual(['deband', 'temporal', 'denoise', 'upscale']);
    expect(steps?.[2]).toMatchObject({ kind: 'denoise', model: DENOISE.id });
    expect(steps?.[3]).toMatchObject({ model: ANIME_2X.id, size: 1080 });
  });

  it('cannot be loaded while a model it needs is missing', () => {
    expect(presetBlock('smooth', input([DENOISE, LIVE_2X]))).toBe('needsModel');
    expect(presetBlock('vhs', input(null))).toBe('needsModel');
  });

  it('cannot be loaded without a model to clean the noise, however complete the rest is', () => {
    // The enlarger and the smoother are there: the clean-up alone is missing.
    expect(presetBlock('anime', input([ANIME_2X]))).toBe('needsModel');
    expect(presetSteps('vhs', input([LIVE_2X, RIFE]))).toBeNull();
  });

  it('cannot be loaded until a video is read, because its steps follow from the video', () => {
    expect(presetBlock('uhd', input(CATALOG, NO_FACTS))).toBe('needsVideo');
    expect(presetBlock('smooth', input(CATALOG, NO_FACTS))).toBe('needsVideo');
  });

  it('cannot be loaded when the video leaves it nothing to do', () => {
    expect(presetBlock('uhd', input(CATALOG, UHD))).toBe('already4k');
    expect(presetBlock('uhd', input(CATALOG, { ...UHD, width: 3200, height: 2000 }))).toBe(
      'past4k',
    );
    expect(presetBlock('smooth', input(CATALOG, { ...SD, fps: 60 }))).toBe('already60');
    expect(presetBlock('smooth', input(CATALOG, { ...SD, fps: 50 }))).toBe('past60');
  });

  it('leaves out the part a video has no use for, and keeps the rest', () => {
    expect(kindsOf(UHD, 'vhs')).toEqual(['temporal', 'denoise', 'interpolate']);
    expect(kindsOf(UHD, 'anime')).toEqual(['deband', 'temporal', 'denoise']);
    expect(kindsOf({ ...SD, fps: 60 }, 'vhs')).toEqual(['temporal', 'denoise', 'upscale']);
  });

  it('gives every step its own id', () => {
    const steps = presetSteps('vhs', input(CATALOG)) ?? [];

    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
  });
});

describe('the factor that makes motion smoothest', () => {
  it('is the largest that brings a video near 60 frames a second without passing it', () => {
    const at = (fps: number) => presetSteps('smooth', input(CATALOG, { ...SD, fps }))?.[0];

    expect(at(30)).toMatchObject({ multiplier: 2 });
    expect(at(20)).toMatchObject({ multiplier: 3 });
    expect(at(15)).toMatchObject({ multiplier: 4 });
  });

  it('is doubled for film, which no whole factor takes to 60', () => {
    expect(smoothest(23.976)).toBe(2);
  });
});
