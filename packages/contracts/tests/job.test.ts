import { describe, expect, it } from 'vitest';
import { jobSpecSchema, MAX_FRAME_RATE, OUTPUT_SIZES } from '../src/job.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const upscale = {
  kind: 'upscale',
  model: 'realesrgan-animevideo-x2',
  tiling: false,
  numStreams: 4,
};

function specWith(step: object) {
  return {
    id: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
    inputPath: 'C:/videos/clip.mp4',
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    steps: [step],
    createdAt: 1,
  };
}

describe('job spec', () => {
  it('gives a step saved before steps had ids an id of its own', () => {
    const parsed = jobSpecSchema.parse(specWith(upscale));

    expect(parsed.steps[0]?.id).toMatch(UUID);
  });

  it('drops the fields an older version wrote instead of rejecting the job', () => {
    const parsed = jobSpecSchema.parse(
      specWith({ ...upscale, backend: 'tensorrt', scale: 4, fp16: true }),
    );

    expect(parsed.steps[0]).not.toHaveProperty('backend');
    expect(parsed.steps[0]).not.toHaveProperty('scale');
  });

  it('is not a job without steps', () => {
    const parsed = jobSpecSchema.safeParse({ ...specWith(upscale), steps: [] });

    expect(parsed.success).toBe(false);
  });

  it('only interpolates by 2, 3 or 4', () => {
    const interpolate = {
      kind: 'interpolate',
      model: 'rife-4.10',
      multiplier: 5,
      sceneDetection: true,
    };

    expect(jobSpecSchema.safeParse(specWith(interpolate)).success).toBe(false);
  });

  it('writes a tile size as width x height', () => {
    const broken = jobSpecSchema.safeParse(specWith({ ...upscale, tileSize: '1024' }));
    const whole = jobSpecSchema.safeParse(specWith({ ...upscale, tileSize: '1024x768' }));

    expect(broken.success).toBe(false);
    expect(whole.success).toBe(true);
  });

  it('takes an output size from the standard list, and keeps a step saved without one', () => {
    const four = jobSpecSchema.parse(specWith({ ...upscale, size: 2160 }));
    const legacy = jobSpecSchema.parse(specWith(upscale));
    const odd = jobSpecSchema.safeParse(specWith({ ...upscale, size: 2000 }));

    expect(four.steps[0]).toMatchObject({ size: 2160 });
    expect(legacy.steps[0]).not.toHaveProperty('size');
    expect(odd.success).toBe(false);
  });

  it('ends the standard sizes at 4K and the frame rate at 60', () => {
    expect(OUTPUT_SIZES).toEqual([720, 1080, 1440, 2160]);
    expect(MAX_FRAME_RATE).toBe(60);
  });
});
