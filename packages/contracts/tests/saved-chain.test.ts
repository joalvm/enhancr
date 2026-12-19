import { describe, expect, it } from 'vitest';
import { bringForwardChain, bringForwardProject, jobStepSchema, projectSchema } from '../src/index';

/** A chain step as an older version saved it: the bundled clean-up, three of its six fixes on. */
const BUNDLED = {
  id: '7c1d3b0a-5b6e-4f3a-9d2c-8e1f0a2b3c4d',
  kind: 'restore',
  model: 'drunet_color',
  numStreams: 8,
  deband: { enabled: true, range: 20 },
  temporal: { enabled: false },
  denoiseML: { enabled: true, sigma: 25 },
  spatial: { enabled: false },
  sharpen: { enabled: true, strength: 0.6 },
  grain: { enabled: false },
};

const UPSCALE = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'upscale',
  model: 'realesr-2x',
  size: 1080,
  tiling: false,
  numStreams: 4,
};

const INTERPOLATE = {
  id: '22222222-2222-4222-8222-222222222222',
  kind: 'interpolate',
  model: 'rife-4.26',
  multiplier: 2,
  sceneDetection: true,
  sceneThreshold: 0.18,
  numStreams: 4,
};

const SHARPEN = { id: BUNDLED.id, kind: 'sharpen', strength: 0.4 };

const kindsOf = (steps: unknown[]) => steps.map((step) => jobStepSchema.parse(step).kind);

describe('a chain an older version saved', () => {
  it('turns the bundled clean-up into one step per fix it had on, with the numbers it carried', () => {
    const steps = bringForwardChain([BUNDLED]).map((step) => jobStepSchema.parse(step));

    expect(steps.map((step) => step.kind)).toEqual(['deband', 'denoise', 'sharpen']);
    expect(steps[0]).toMatchObject({ kind: 'deband', range: 20, y: 64, cb: 64, cr: 64 });
    expect(steps[1]).toMatchObject({
      kind: 'denoise',
      model: 'drunet_color',
      sigma: 25,
      numStreams: 8,
    });
    expect(steps[2]).toMatchObject({ kind: 'sharpen', strength: 0.6 });
  });

  it('gives every step its own id, none the one the clean-up had', () => {
    const ids = bringForwardChain([BUNDLED]).map((step) => jobStepSchema.parse(step).id);

    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain(BUNDLED.id);
  });

  it('puts them where the video goes through them, among the steps that already were', () => {
    expect(kindsOf(bringForwardChain([BUNDLED, UPSCALE, INTERPOLATE]))).toEqual([
      'deband',
      'denoise',
      'upscale',
      'sharpen',
      'interpolate',
    ]);
  });

  it('gives no step for a clean-up with nothing on', () => {
    const nothing = {
      ...BUNDLED,
      deband: { enabled: false },
      denoiseML: { enabled: false },
      sharpen: { enabled: false },
    };

    expect(bringForwardChain([nothing, UPSCALE])).toEqual([UPSCALE]);
  });

  it('leaves a noise fix out when no model could ever run it', () => {
    expect(kindsOf(bringForwardChain([{ ...BUNDLED, model: null }]))).toEqual([
      'deband',
      'sharpen',
    ]);
    expect(kindsOf(bringForwardChain([{ ...BUNDLED, model: undefined }]))).toEqual([
      'deband',
      'sharpen',
    ]);
  });

  it('takes a fix the clean-up does not mention as off', () => {
    const { grain: _grain, ...withoutGrain } = BUNDLED;

    expect(kindsOf(bringForwardChain([withoutGrain]))).toEqual(['deband', 'denoise', 'sharpen']);
  });

  it('leaves a clean-up whole when a fix on carries numbers its step cannot take', () => {
    const off = { ...BUNDLED, deband: { enabled: true, range: 999 } };

    expect(bringForwardChain([off, UPSCALE])).toEqual([UPSCALE, off]);
  });

  it('keeps the loose steps it finds, in the order the video goes through them', () => {
    expect(bringForwardChain([SHARPEN, INTERPOLATE, UPSCALE])).toEqual([
      UPSCALE,
      SHARPEN,
      INTERPOLATE,
    ]);
  });

  it('leaves a clean-up it cannot read whole as it was, so nothing is invented', () => {
    const broken = { ...BUNDLED, deband: 3 };

    // It goes last, for the contract to refuse: it is no step the video goes through.
    expect(bringForwardChain([broken, UPSCALE])).toEqual([UPSCALE, broken]);
  });
});

describe('a project an older version saved', () => {
  const saved = {
    id: '33333333-3333-4333-8333-333333333333',
    media: [],
    canvas: { width: 1920, height: 1080, fpsNum: 30, fpsDen: 1 },
    tracks: [{ kind: 'video', clips: [] }],
    steps: [BUNDLED, UPSCALE],
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    createdAt: 1,
    updatedAt: 2,
  };

  it('opens again, its chain made of steps the contract knows', () => {
    const opened = projectSchema.parse(bringForwardProject(saved));

    expect(opened.steps.map((step) => step.kind)).toEqual([
      'deband',
      'denoise',
      'upscale',
      'sharpen',
    ]);
    expect(opened.id).toBe(saved.id);
  });

  it('leaves alone whatever is not a project, or a project whose chain needs nothing', () => {
    const cut = { ...saved, steps: [] };

    expect(bringForwardProject(cut)).toEqual(cut);
    expect(bringForwardProject(7)).toBe(7);
    expect(bringForwardProject('x')).toBe('x');
  });
});
