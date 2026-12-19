import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  type JobStep,
  jobSpecSchema,
  jobStepSchema,
  MAX_FRAME_RATE,
  OPTION_ORDER,
  OUTPUT_SIZES,
} from '../src/job.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const upscale = {
  kind: 'upscale',
  model: 'realesrgan-animevideo-x2',
  tiling: false,
  numStreams: 4,
};

const CLASSES = [
  { kind: 'deband', range: 15, y: 64, cb: 64, cr: 64 },
  { kind: 'temporal', thsad: 400, blockSize: 16 },
  { kind: 'denoise', model: 'drunet_color', sigma: 15, numStreams: 4 },
  { kind: 'spatial', sigma: 2, blockSize: 16 },
  { kind: 'sharpen', strength: 0.4 },
  { kind: 'grain', strength: 4, seed: 1 },
];

/**
 * The numbers each class carried as a restore mode, written out: they are the oracle.
 * Bounds are `[low, high]`; a null high means the schema sets no ceiling.
 */
const CLASS_NUMBERS = [
  {
    kind: 'deband',
    required: {},
    defaults: { range: 15, y: 64, cb: 64, cr: 64 },
    bounds: { range: [1, 255], y: [0, 255], cb: [0, 255], cr: [0, 255] },
    alsoRejected: [] as number[],
  },
  {
    kind: 'temporal',
    required: {},
    defaults: { thsad: 400, blockSize: 16 },
    bounds: { thsad: [16, 2048], blockSize: [8, 32] },
    alsoRejected: [64],
  },
  {
    kind: 'denoise',
    required: { model: 'drunet_color' },
    defaults: { model: 'drunet_color', sigma: 15, numStreams: 4 },
    bounds: { sigma: [1, 100], numStreams: [1, 16] },
    alsoRejected: [] as number[],
  },
  {
    kind: 'spatial',
    required: {},
    defaults: { sigma: 2, blockSize: 16 },
    bounds: { sigma: [0.1, 10], blockSize: [8, 32] },
    alsoRejected: [64],
  },
  {
    kind: 'sharpen',
    required: {},
    defaults: { strength: 0.4 },
    bounds: { strength: [0, 1] },
    alsoRejected: [] as number[],
  },
  {
    kind: 'grain',
    required: {},
    defaults: { strength: 4, seed: 1 },
    bounds: { strength: [0, 20], seed: [0, null] },
    alsoRejected: [] as number[],
  },
];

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

  it('takes each enhancement class as a step of its own', () => {
    for (const step of CLASSES) {
      const parsed = jobSpecSchema.safeParse(specWith(step));

      expect(parsed.success, `kind ${step.kind}`).toBe(true);
    }
  });

  it('rejects an enhancement class parameter outside its mode numbers', () => {
    const broken = jobSpecSchema.safeParse(specWith({ ...CLASSES[5], strength: 40 }));
    const wrongBlock = jobSpecSchema.safeParse(specWith({ ...CLASSES[1], blockSize: 12 }));

    expect(broken.success).toBe(false);
    expect(wrongBlock.success).toBe(false);
  });

  it('fills each class with exactly its mode numbers when the step carries none', () => {
    for (const { kind, required, defaults } of CLASS_NUMBERS) {
      const parsed = jobSpecSchema.parse(specWith({ kind, ...required }));

      expect(parsed.steps[0], `kind ${kind}`).toEqual({
        id: expect.any(String),
        kind,
        ...defaults,
      });
    }
  });

  it('bounds every class number at its mode minimum and maximum, and blockSize at its three sizes', () => {
    for (const { kind, required, bounds, alsoRejected } of CLASS_NUMBERS) {
      for (const [field, [low, high]] of Object.entries(bounds)) {
        const at = (value: number) =>
          jobSpecSchema.safeParse(specWith({ kind, ...required, [field]: value }));

        expect(at(low - 1).success, `${kind}.${field} below ${low}`).toBe(false);
        expect(at(low).success, `${kind}.${field} at ${low}`).toBe(true);

        if (high !== null) {
          expect(at(high).success, `${kind}.${field} at ${high}`).toBe(true);
          expect(at(high + 1).success, `${kind}.${field} above ${high}`).toBe(false);
        }
      }

      for (const value of alsoRejected) {
        const block = jobSpecSchema.safeParse(specWith({ kind, ...required, blockSize: value }));

        expect(block.success, `${kind}.blockSize ${value}`).toBe(false);
      }
    }
  });

  it('rejects a denoise step that names no model', () => {
    const bare = jobSpecSchema.safeParse(specWith({ kind: 'denoise', sigma: 15 }));
    const empty = jobSpecSchema.safeParse(specWith({ kind: 'denoise', model: '' }));

    expect(bare.success).toBe(false);
    expect(empty.success).toBe(false);
  });

  it('keeps a restore mode off when the saved chain does not say', () => {
    type Restore = Extract<JobStep, { kind: 'restore' }>;
    const MODES = [
      'deband',
      'temporal',
      'denoiseML',
      'spatial',
      'sharpen',
      'grain',
    ] as const satisfies readonly (keyof Restore)[];

    for (const mode of MODES) {
      const parsed = jobStepSchema.parse({ kind: 'restore', [mode]: {} });

      if (parsed.kind !== 'restore') {
        throw new Error('a restore step parsed as another kind');
      }

      expect(parsed[mode].enabled, mode).toBe(false);
    }
  });

  it('fixes the order of the eight passes with the contracts fixed case', () => {
    const cases = JSON.parse(
      readFileSync(new URL('./fixtures/option-order-cases.json', import.meta.url), 'utf8'),
    ) as { optionOrder: readonly string[] };

    expect([...OPTION_ORDER]).toEqual(cases.optionOrder);
  });
});
