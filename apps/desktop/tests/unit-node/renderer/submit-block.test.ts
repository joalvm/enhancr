import {
  defaultAppSettings,
  type InterpolateStep,
  type JobStep,
  type RestoreStep,
  type VideoProbe,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import { stages } from '../../../src/renderer/features/workspace/lib/stages';
import {
  newInterpolate,
  newRestore,
  newUpscale,
} from '../../../src/renderer/features/workspace/lib/steps';
import {
  beyondLimit,
  blockOfVideo,
} from '../../../src/renderer/features/workspace/lib/submit-block';

const HD: Facts = { width: 1920, height: 1080, fps: 24, frames: 1440 };
const UHD: Facts = { width: 3840, height: 2160, fps: 24, frames: 1440 };

const ID = {
  a: '11111111-1111-4111-8111-111111111111',
  b: '22222222-2222-4222-8222-222222222222',
};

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

/** A clean-up step with only the fixes named switched on. */
function cleanup(id: string, ...on: ('denoiseML' | 'sharpen')[]): RestoreStep {
  const base = newRestore('drunet');

  return {
    ...base,
    id,
    denoiseML: { enabled: on.includes('denoiseML'), sigma: 15 },
    sharpen: { enabled: on.includes('sharpen'), strength: 0.4 },
  };
}

function upscale(size: 720 | 1080 | 1440 | 2160): JobStep {
  return { ...newUpscale('live-2x', defaultAppSettings, size), id: ID.a };
}

function smooth(multiplier: 2 | 3 | 4): InterpolateStep {
  return { ...newInterpolate('rife', defaultAppSettings), id: ID.b, multiplier };
}

describe('what stops a chain from being queued', () => {
  it('asks for a video before anything else', () => {
    expect(blockOfVideo(null, [], [], false)).toBe('needsVideo');
    expect(blockOfVideo(null, [cleanup(ID.a, 'denoiseML')], [], false)).toBe('needsVideo');
  });

  it('asks for at least one enhancement', () => {
    expect(blockOfVideo(null, [], [], true)).toBe('needsStep');
  });

  it('refuses a clean-up step that would do nothing', () => {
    expect(blockOfVideo(probe(HD), [cleanup(ID.a)], [], true)).toBe('needsFix');
    expect(blockOfVideo(probe(HD), [cleanup(ID.a, 'denoiseML'), cleanup(ID.b)], [], true)).toBe(
      'needsFix',
    );
  });

  it('asks for at least one step switched on, and leaves out those that are off', () => {
    expect(blockOfVideo(probe(HD), [cleanup(ID.a, 'denoiseML')], [ID.a], true)).toBe('needsOn');
    expect(
      blockOfVideo(probe(HD), [cleanup(ID.a, 'denoiseML'), cleanup(ID.b)], [ID.b], true),
    ).toBeNull();
  });

  it('lets a chain through once every step has work in it and fits the video', () => {
    expect(blockOfVideo(probe(HD), [cleanup(ID.a, 'sharpen'), smooth(2)], [], true)).toBeNull();
    expect(blockOfVideo(probe(HD), [upscale(2160)], [], true)).toBeNull();
  });
});

describe('a step that asks for more than the video allows', () => {
  it('keeps the chain from being queued: a size the video already has, or a rate past 60', () => {
    expect(blockOfVideo(probe(HD), [upscale(1080)], [], true)).toBe('needsSize');
    expect(blockOfVideo(probe(HD), [smooth(3)], [], true)).toBe('needsSize');
  });

  it('does not count while it is switched off', () => {
    expect(blockOfVideo(probe(HD), [upscale(1080)], [ID.a], true)).toBe('needsOn');
    expect(blockOfVideo(probe(HD), [upscale(2160), smooth(3)], [ID.b], true)).toBeNull();
  });

  it('is not judged until the video has been read', () => {
    expect(blockOfVideo(null, [upscale(720), smooth(4)], [], true)).toBeNull();
  });
});

describe('the first step that asks for more than the video allows', () => {
  /** The stages of a chain over a video, with no catalog: a step with a size needs no model to say where it ends. */
  function stagesOf(facts: Facts, steps: readonly JobStep[]): Facts[] {
    return stages(probe(facts), steps, null);
  }

  it('is an upscale that asks for a size the video has already reached', () => {
    expect(beyondLimit(stagesOf(HD, [upscale(1080)]), [upscale(1080)], [])).toBe(ID.a);
  });

  it('is an interpolation that would pass 60 frames a second', () => {
    expect(beyondLimit(stagesOf(HD, [smooth(3)]), [smooth(3)], [])).toBe(ID.b);
  });

  it('is none while every step fits, and a switched-off step does not count', () => {
    expect(beyondLimit(stagesOf(HD, [upscale(2160)]), [upscale(2160)], [])).toBeNull();

    const steps = [upscale(2160), smooth(3)];

    expect(beyondLimit(stagesOf(HD, steps), steps, [ID.b])).toBeNull();
  });

  it('is none for a chain with nothing that changes size or rate', () => {
    expect(beyondLimit(stagesOf(UHD, [cleanup(ID.a)]), [cleanup(ID.a)], [])).toBeNull();
    expect(beyondLimit([NO_FACTS], [], [])).toBeNull();
  });
});
