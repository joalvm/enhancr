import {
  defaultAppSettings,
  type InterpolateStep,
  type JobStep,
  type ModelCategory,
  type ModelInfo,
  type VideoProbe,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import {
  beyondLimit,
  optionLimit,
  refusalOf,
} from '../../../src/renderer/features/workspace/lib/option-limits';
import type { OptionSeed } from '../../../src/renderer/features/workspace/lib/option-list';
import { stages } from '../../../src/renderer/features/workspace/lib/stages';
import {
  newDeband,
  newInterpolate,
  newUpscale,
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
  modelOf('rife', 'interpolate', null),
  modelOf('drunet', 'restore', null),
];

const HD: Facts = { width: 1920, height: 1080, fps: 24, frames: 1440 };
const FULL_HD: Facts = { width: 854, height: 480, fps: 24, frames: 1422 };
const UHD: Facts = { width: 3840, height: 2160, fps: 24, frames: 1440 };

const ID = {
  a: '11111111-1111-4111-8111-111111111111',
  b: '22222222-2222-4222-8222-222222222222',
};

function seed(before: Facts, catalog: readonly ModelInfo[] | null = CATALOG): OptionSeed {
  return { catalog, settings: defaultAppSettings, before };
}

function probe(facts: Facts): VideoProbe {
  return {
    path: 'C:/v/clip.mp4',
    width: facts.width ?? 0,
    height: facts.height ?? 0,
    fps: facts.fps ?? 0,
    fpsNum: facts.fps ?? 0,
    fpsDen: 1,
    durationSeconds: 60,
    frameCount: facts.frames ?? 0,
    pixFmt: 'yuv420p',
    bitDepth: 8,
    sizeBytes: 1,
    streams: [],
  };
}

function upscale(size: 720 | 1080 | 1440 | 2160): JobStep {
  return { ...newUpscale('live-2x', defaultAppSettings, size), id: ID.a };
}

function smooth(multiplier: 2 | 3 | 4): InterpolateStep {
  return { ...newInterpolate('rife', defaultAppSettings), id: ID.b, multiplier };
}

describe('why an option has nothing to offer a video', () => {
  it('is the size an upscale would pass, and the rate an interpolation would pass', () => {
    expect(refusalOf('upscale', { ...HD, width: 3840, height: 2160 })).toBe('already4k');
    expect(refusalOf('upscale', { ...HD, width: 3200, height: 2000 })).toBe('past4k');
    expect(refusalOf('interpolate', { ...FULL_HD, fps: 60 })).toBe('already60');
    expect(refusalOf('interpolate', { ...FULL_HD, fps: 50 })).toBe('past60');
  });

  it('is nothing while the video is not read, or for the kinds that ask nothing of it', () => {
    expect(refusalOf('upscale', NO_FACTS)).toBeNull();
    expect(refusalOf('interpolate', NO_FACTS)).toBeNull();
    expect(refusalOf('deband', FULL_HD)).toBeNull();
    expect(refusalOf('grain', NO_FACTS)).toBeNull();
  });
});

describe('the first step that asks for more than the video allows', () => {
  /** The stages of a chain over a video, with no catalog: a step with a size needs no model to say where it ends. */
  function stagesOf(facts: Facts, steps: readonly JobStep[]): Facts[] {
    return stages(probe(facts), steps, null);
  }

  it('is an upscale that asks for a size the video has already reached', () => {
    expect(beyondLimit(stagesOf(HD, [upscale(1080)]), [upscale(1080)])).toBe(ID.a);
  });

  it('is an interpolation that would pass 60 frames a second', () => {
    expect(beyondLimit(stagesOf(HD, [smooth(3)]), [smooth(3)])).toBe(ID.b);
  });

  it('is the first of two that ask too much, in the order the video meets them', () => {
    const chain = [smooth(3), upscale(1080)];

    expect(beyondLimit(stagesOf(HD, chain), chain)).toBe(ID.b);
  });

  it('is none for a step with no clip known before it', () => {
    expect(beyondLimit([], [upscale(1080)])).toBeNull();
  });

  it('is none while every step fits', () => {
    expect(beyondLimit(stagesOf(HD, [upscale(2160)]), [upscale(2160)])).toBeNull();
  });

  it('is none for a chain with nothing that changes size or rate', () => {
    const deband = { ...newDeband(), id: ID.a };

    expect(beyondLimit(stagesOf(UHD, [deband]), [deband])).toBeNull();
    expect(beyondLimit([NO_FACTS], [])).toBeNull();
  });
});

describe('why an option cannot be turned on for this video', () => {
  it('is the video reason, for each of the four', () => {
    expect(optionLimit('upscale', seed({ ...HD, width: 3840, height: 2160 }))).toBe('already4k');
    expect(optionLimit('upscale', seed({ ...HD, width: 3200, height: 2000 }))).toBe('past4k');
    expect(optionLimit('interpolate', seed({ ...FULL_HD, fps: 60 }))).toBe('already60');
    expect(optionLimit('interpolate', seed({ ...FULL_HD, fps: 50 }))).toBe('past60');
  });

  it('is the video reason before the model: the video decides first', () => {
    expect(optionLimit('upscale', seed(UHD, null))).toBe('already4k');
  });

  it('is the model when the video leaves room and none can run the option', () => {
    expect(optionLimit('upscale', seed(HD, null))).toBe('needsModel');
    expect(optionLimit('interpolate', seed(HD, []))).toBe('needsModel');
  });

  it('says the model even without a video, where size and rate stay quiet', () => {
    expect(optionLimit('upscale', seed(NO_FACTS, null))).toBe('needsModel');
    expect(optionLimit('upscale', seed(NO_FACTS))).toBeNull();
    expect(optionLimit('interpolate', seed(NO_FACTS))).toBeNull();
  });

  it('is nothing for an option this video can take', () => {
    expect(optionLimit('upscale', seed(HD))).toBeNull();
    expect(optionLimit('deband', seed(HD, null))).toBeNull();
    expect(optionLimit('denoise', seed(HD))).toBeNull();
  });

  it('is nothing for an option that asks nothing of the video and has its step without a model', () => {
    expect(optionLimit('sharpen', seed(NO_FACTS, null))).toBeNull();
  });
});
