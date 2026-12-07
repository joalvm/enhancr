import { describe, expect, it } from 'vitest';
import { videoProbeSchema } from '../src/media.js';

const PROBE = {
  path: 'C:/videos/clip.mp4',
  width: 854,
  height: 480,
  fps: 23.976,
  durationSeconds: 59.25,
  frameCount: 1422,
  pixFmt: 'yuv420p',
  bitDepth: 8,
  sizeBytes: 12_900_000,
  streams: [],
};

describe('video probe', () => {
  it('gives the frame rate as the container declares it', () => {
    const parsed = videoProbeSchema.parse({ ...PROBE, fpsNum: 24000, fpsDen: 1001 });

    expect(parsed.fpsNum).toBe(24000);
    expect(parsed.fpsDen).toBe(1001);
  });

  it('says nothing of the rate when the container declares none', () => {
    const parsed = videoProbeSchema.parse({ ...PROBE, fps: null, fpsNum: null, fpsDen: null });

    expect(parsed.fpsNum).toBeNull();
    expect(parsed.fpsDen).toBeNull();
  });

  it('refuses a rate that is not a fraction of whole numbers', () => {
    expect(videoProbeSchema.safeParse({ ...PROBE, fpsNum: 23.976, fpsDen: 1 }).success).toBe(false);
  });
});
