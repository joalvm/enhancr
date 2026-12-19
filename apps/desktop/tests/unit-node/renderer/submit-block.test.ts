import {
  defaultAppSettings,
  type InterpolateStep,
  type JobStep,
  type VideoProbe,
} from '@contracts';
import { describe, expect, it } from 'vitest';
import type { Facts } from '../../../src/renderer/features/workspace/lib/facts';
import {
  newInterpolate,
  newSharpen,
  newUpscale,
} from '../../../src/renderer/features/workspace/lib/steps';
import { blockOfVideo } from '../../../src/renderer/features/workspace/lib/submit-block';

const HD: Facts = { width: 1920, height: 1080, fps: 24, frames: 1440 };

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

function upscale(size: 720 | 1080 | 1440 | 2160): JobStep {
  return { ...newUpscale('live-2x', defaultAppSettings, size), id: ID.a };
}

function smooth(multiplier: 2 | 3 | 4): InterpolateStep {
  return { ...newInterpolate('rife', defaultAppSettings), id: ID.b, multiplier };
}

describe('what stops a chain from being queued', () => {
  it('asks for a video before anything else', () => {
    expect(blockOfVideo(null, [], false)).toBe('needsVideo');
    expect(blockOfVideo(null, [upscale(2160)], false)).toBe('needsVideo');
  });

  it('asks for at least one enhancement', () => {
    expect(blockOfVideo(null, [], true)).toBe('needsStep');
  });

  it('lets a chain through once every step fits the video', () => {
    expect(blockOfVideo(probe(HD), [{ ...newSharpen(), id: ID.a }, smooth(2)], true)).toBeNull();
    expect(blockOfVideo(probe(HD), [upscale(2160)], true)).toBeNull();
    expect(blockOfVideo(probe(HD), [{ ...newSharpen(), id: ID.a }], true)).toBeNull();
  });
});

describe('a step that asks for more than the video allows', () => {
  it('keeps the chain from being queued: a size the video already has, or a rate past 60', () => {
    expect(blockOfVideo(probe(HD), [upscale(1080)], true)).toBe('needsSize');
    expect(blockOfVideo(probe(HD), [smooth(3)], true)).toBe('needsSize');
  });

  it('is not judged until the video has been read', () => {
    expect(blockOfVideo(null, [upscale(720), smooth(4)], true)).toBeNull();
  });
});
