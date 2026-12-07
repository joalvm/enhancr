import { describe, expect, it } from 'vitest';
import { backendCommandSchema, backendEventSchema } from '../src/backend-protocol.js';
import { blockDoneSchema, blockRequestSchema } from '../src/processing.js';

const ID = '11111111-2222-4333-8444-555555555555';
const RECIPE = '9f2c41d7a8b34e6f';
const STEP = { kind: 'interpolate', model: 'rife-4.26', multiplier: 2, sceneDetection: false };

const REQUEST = {
  id: ID,
  source: 'D:/videos/clip.mp4',
  frameCount: 240,
  fpsNum: 24,
  fpsDen: 1,
  index: 1,
  steps: [STEP],
  recipe: RECIPE,
  folder: 'D:/projects/a-project/processed/clip/9f2c41d7a8b34e6f',
};

const MANIFEST = {
  index: 1,
  recipe: RECIPE,
  start: 48,
  end: 144,
  frames: 192,
  width: 1920,
  height: 1080,
  fpsNum: 48,
  fpsDen: 1,
};

describe('blockRequestSchema', () => {
  it('names a block of a medium: the medium, how long and at what rate it is, and the recipe', () => {
    const request = blockRequestSchema.parse(REQUEST);

    expect(request).toMatchObject({ id: ID, index: 1, frameCount: 240, recipe: RECIPE });
    expect(request.steps[0]?.kind).toBe('interpolate');
  });

  it('refuses a medium with no frames or without its exact rate: its blocks cannot be cut', () => {
    expect(blockRequestSchema.safeParse({ ...REQUEST, frameCount: 0 }).success).toBe(false);
    expect(blockRequestSchema.safeParse({ ...REQUEST, fpsNum: null }).success).toBe(false);
    expect(blockRequestSchema.safeParse({ ...REQUEST, fpsDen: undefined }).success).toBe(false);
  });

  it('refuses a block asked for with nothing to process', () => {
    expect(blockRequestSchema.safeParse({ ...REQUEST, steps: [] }).success).toBe(false);
  });

  it('refuses a block below the first one, and an id that is not one', () => {
    expect(blockRequestSchema.safeParse({ ...REQUEST, index: -1 }).success).toBe(false);
    expect(blockRequestSchema.safeParse({ ...REQUEST, id: 'block-1' }).success).toBe(false);
  });

  it('refuses a request that does not say which recipe made it or where it goes', () => {
    expect(blockRequestSchema.safeParse({ ...REQUEST, recipe: '' }).success).toBe(false);
    expect(blockRequestSchema.safeParse({ ...REQUEST, folder: '' }).success).toBe(false);
  });
});

describe('blockDoneSchema', () => {
  it('records what a block left: the frames it holds and what the chain made of them', () => {
    expect(blockDoneSchema.parse(MANIFEST)).toEqual(MANIFEST);
  });

  it('refuses a block that holds no frame, or ends before it starts', () => {
    expect(blockDoneSchema.safeParse({ ...MANIFEST, end: 48 }).success).toBe(false);
    expect(blockDoneSchema.safeParse({ ...MANIFEST, end: 47 }).success).toBe(false);
    expect(blockDoneSchema.safeParse({ ...MANIFEST, frames: 0 }).success).toBe(false);
  });

  it('refuses a picture with no size or no rate', () => {
    expect(blockDoneSchema.safeParse({ ...MANIFEST, width: 0 }).success).toBe(false);
    expect(blockDoneSchema.safeParse({ ...MANIFEST, fpsDen: undefined }).success).toBe(false);
  });
});

describe('block events', () => {
  it('tell how far a block is, and how it ended, under the block’s own id', () => {
    const progress = backendEventSchema.parse({
      type: 'block.progress',
      blockId: ID,
      frame: 48,
      totalFrames: 96,
      fps: null,
      etaSeconds: null,
    });
    const done = backendEventSchema.parse({
      type: 'block.done',
      blockId: ID,
      ok: false,
      error: { code: 'pipeline-failed', message: 'the render is incomplete' },
    });

    expect(progress).toEqual({
      type: 'block.progress',
      blockId: ID,
      frame: 48,
      totalFrames: 96,
      fps: null,
      etaSeconds: null,
    });
    expect(done).toEqual({
      type: 'block.done',
      blockId: ID,
      ok: false,
      error: { code: 'pipeline-failed', message: 'the render is incomplete' },
    });
  });

  it('never say a block by a field named id: main would read the line as an answer', () => {
    const byId = backendEventSchema.safeParse({
      type: 'block.done',
      id: ID,
      ok: true,
    });

    expect(byId.success).toBe(false);
  });

  it('never let a block that failed go without its coded error, nor one without its id', () => {
    expect(
      backendEventSchema.safeParse({ type: 'block.done', blockId: ID, ok: false }).success,
    ).toBe(false);
    expect(
      backendEventSchema.safeParse({
        type: 'block.done',
        blockId: ID,
        ok: false,
        error: 'failed',
      }).success,
    ).toBe(false);
    expect(
      backendEventSchema.safeParse({ type: 'block.progress', frame: 1, totalFrames: 2 }).success,
    ).toBe(false);
  });

  it('is asked of the backend as one command', () => {
    expect(backendCommandSchema.parse('blocks.process')).toBe('blocks.process');
    expect(backendCommandSchema.safeParse('blocks.cancel').success).toBe(false);
  });
});
