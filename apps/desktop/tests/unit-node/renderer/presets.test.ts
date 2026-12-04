import { defaultAppSettings, type ModelInfo, type ModelUse } from '@contracts';
import { describe, expect, it } from 'vitest';
import { presetSteps, toSixty } from '../../../src/renderer/features/workspace/lib/presets';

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

function input(catalog: readonly ModelInfo[] | null, fps: number | null = 23.976) {
  return { catalog, settings: defaultAppSettings, fps };
}

describe('a preset', () => {
  it('restores old video: cleans up, doubles the size, then smooths to 60 fps', () => {
    const steps = presetSteps('vhs', input(CATALOG));

    expect(steps?.map((step) => step.kind)).toEqual(['restore', 'upscale', 'interpolate']);
    expect(steps?.[1]).toMatchObject({ model: LIVE_2X.id });
    expect(steps?.[2]).toMatchObject({ model: RIFE.id, multiplier: 3, sceneDetection: true });
  });

  it('reaches 4K with two 2× passes when there is no 4× model', () => {
    const steps = presetSteps('uhd', input(CATALOG));

    expect(steps?.map((step) => step.model)).toEqual([LIVE_2X.id, LIVE_2X.id]);
  });

  it('uses one 4× model when there is one', () => {
    const four = model('live-4x', 'upscale', 'liveAction', 4);

    expect(presetSteps('uhd', input([...CATALOG, four]))?.map((step) => step.model)).toEqual([
      four.id,
    ]);
  });

  it('cleans anime with banding smoothed and enlarges it with an anime model', () => {
    const steps = presetSteps('anime', input(CATALOG));

    expect(steps?.[0]).toMatchObject({ kind: 'restore', deband: { enabled: true } });
    expect(steps?.[1]).toMatchObject({ model: ANIME_2X.id });
  });

  it('cannot be built while a model it needs is missing', () => {
    expect(presetSteps('smooth', input([DENOISE, LIVE_2X]))).toBeNull();
    expect(presetSteps('vhs', input(null))).toBeNull();
  });

  it('gives every step its own id', () => {
    const steps = presetSteps('uhd', input(CATALOG)) ?? [];

    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
  });
});

describe('smoothing to 60 fps', () => {
  it('takes the smallest whole multiple that reaches it', () => {
    expect(toSixty(30)).toBe(2);
    expect(toSixty(23.976)).toBe(3);
    expect(toSixty(15)).toBe(4);
    expect(toSixty(null)).toBe(2);
  });
});
