import type { InterpolateStep, ModelInfo, RestoreStep, UpscaleStep } from '@contracts';
import { describe, expect, it } from 'vitest';
import { NO_FACTS } from '../../../src/renderer/features/workspace/lib/stages';
import { newRestore } from '../../../src/renderer/features/workspace/lib/steps';
import { upscaleEffect } from '../../../src/renderer/features/workspace/lib/summary';
import { stepSummary } from '../../../src/renderer/shell/job-summary';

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

const interpolate = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'interpolate',
  model: 'rife-4.10',
  multiplier: 2,
  sceneDetection: false,
  sceneThreshold: 0.2,
  numStreams: 4,
} satisfies InterpolateStep;

describe('what a step does, in one line', () => {
  it('names the fixes that are switched on, in the order they are listed', () => {
    const step = { ...newRestore('dpir'), sharpen: { enabled: true, strength: 0.4 } };

    expect(stepSummary(step, undefined)).toBe('Remove noise · Sharpen');
  });

  it('says so when a clean-up step has nothing switched on', () => {
    const step = { ...newRestore('dpir'), denoiseML: { enabled: false, sigma: 15 } };

    expect(stepSummary(step, undefined)).toBe('Nothing switched on yet');
  });

  it('lists them the way the step lists its fixes, not the way the video meets them', () => {
    const step = {
      ...newRestore('dpir'),
      temporal: { enabled: true, thsad: 400, blockSize: 16 } satisfies RestoreStep['temporal'],
    };

    expect(stepSummary(step, undefined)).toBe('Remove noise · Reduce flicker');
  });

  it('counts the fixes beyond the second instead of letting the line run off', () => {
    const step = {
      ...newRestore('dpir'),
      temporal: { enabled: true, thsad: 400, blockSize: 16 } satisfies RestoreStep['temporal'],
      sharpen: { enabled: true, strength: 0.4 } satisfies RestoreStep['sharpen'],
    };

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

  it('says whether a smooth-motion step keeps scene cuts apart', () => {
    expect(stepSummary(interpolate, undefined)).toBe('Scene cuts not detected');
    expect(stepSummary({ ...interpolate, sceneDetection: true }, undefined)).toBe(
      'Keeps scene cuts',
    );
  });
});

describe('what a resolution model does to the video on the stage', () => {
  it('says the size the picture becomes', () => {
    expect(upscaleEffect(upscale, SD, modelOf(2))).toBe('Makes it 1708×960');
  });

  it('says only how much bigger while the video has not been read', () => {
    expect(upscaleEffect(upscale, NO_FACTS, modelOf(2))).toBe('2× bigger');
  });

  it('leaves the size to a model nobody knows it for', () => {
    expect(upscaleEffect(upscale, SD, modelOf(null))).toBe('Size set by the model');
  });
});
