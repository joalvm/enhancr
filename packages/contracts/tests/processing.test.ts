import { describe, expect, it } from 'vitest';
import { backendCommandSchema, backendEventSchema } from '../src/backend-protocol.js';
import {
  blockDoneSchema,
  blockRequestSchema,
  blockWantedSchema,
  processingInventorySchema,
  processingStateSchema,
  processingTargetSchema,
} from '../src/processing.js';

const ID = '11111111-2222-4333-8444-555555555555';
const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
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

const WANTED = {
  media: ID,
  source: 'D:/videos/clip.mp4',
  frameCount: 240,
  fpsNum: 24,
  fpsDen: 1,
  index: 1,
};

describe('blockWantedSchema', () => {
  it('names a block the way the project knows it: its medium, and its place in it', () => {
    expect(blockWantedSchema.parse(WANTED)).toEqual(WANTED);
  });

  it('carries what the medium is, as it was probed: its blocks cannot be cut without it', () => {
    expect(blockWantedSchema.safeParse({ ...WANTED, fpsDen: undefined }).success).toBe(false);
    expect(blockWantedSchema.safeParse({ ...WANTED, source: '' }).success).toBe(false);
    expect(blockWantedSchema.safeParse({ ...WANTED, frameCount: 0 }).success).toBe(false);
  });

  it('carries no recipe and no folder: where the material goes is for main to decide', () => {
    const stray = { ...WANTED, recipe: RECIPE, folder: 'C:/Windows' };

    expect(blockWantedSchema.parse(stray)).toEqual(WANTED);
    expect(blockWantedSchema.safeParse({ ...WANTED, media: 'clip.mp4' }).success).toBe(false);
  });
});

describe('processingTargetSchema', () => {
  it('is a project’s chain and the blocks that go through it, already in order', () => {
    const target = processingTargetSchema.parse({
      project: PROJECT,
      steps: [STEP],
      blocks: [WANTED],
    });

    expect(target.project).toBe(PROJECT);
    expect(target.steps[0]?.kind).toBe('interpolate');
  });

  it('refuses a target of no project, with no chain to go through, or with a block that is not one', () => {
    const stray = { project: 'a-project', steps: [STEP], blocks: [WANTED] };
    const bare = { project: PROJECT, steps: [], blocks: [WANTED] };
    const broken = { project: PROJECT, steps: [STEP], blocks: [WANTED, { ...WANTED, index: -1 }] };

    expect(processingTargetSchema.safeParse(stray).success).toBe(false);
    expect(processingTargetSchema.safeParse(bare).success).toBe(false);
    expect(processingTargetSchema.safeParse(broken).success).toBe(false);
  });

  it('may ask for no block: a project whose every block is made', () => {
    expect(
      processingTargetSchema.safeParse({ project: PROJECT, steps: [STEP], blocks: [] }).success,
    ).toBe(true);
  });
});

describe('processingStateSchema', () => {
  it('counts the target in two numbers, and names the block it holds and how far it is', () => {
    const state = processingStateSchema.parse({
      done: 2,
      pending: 3,
      active: { block: { media: ID, index: 4 }, progress: 0.5 },
      failure: null,
    });

    expect(state.active?.block.index).toBe(4);
    expect(state.pending).toBe(3);
  });

  it('holds nothing and has failed nothing while no target is being made', () => {
    expect(
      processingStateSchema.safeParse({ done: 0, pending: 0, active: null, failure: null }).success,
    ).toBe(true);
  });

  it('says which block could not be made, and with what code', () => {
    const state = processingStateSchema.parse({
      done: 0,
      pending: 5,
      active: null,
      failure: { block: { media: ID, index: 0 }, error: { code: 'disk-space', message: 'full' } },
    });

    expect(state.failure?.error.code).toBe('disk-space');
  });

  it('refuses a progress past the whole, a failure without a code, and a count below zero', () => {
    const whole = { done: 0, pending: 1, active: null, failure: null };

    expect(
      processingStateSchema.safeParse({ ...whole, active: { block: WANTED, progress: 1.5 } })
        .success,
    ).toBe(false);
    expect(
      processingStateSchema.safeParse({
        ...whole,
        failure: { block: WANTED, error: { message: 'x' } },
      }).success,
    ).toBe(false);
    expect(processingStateSchema.safeParse({ ...whole, done: -1 }).success).toBe(false);
  });
});

describe('processingInventorySchema', () => {
  it('answers for each block asked, in the order it was asked', () => {
    expect(processingInventorySchema.parse([true, false, true])).toEqual([true, false, true]);
  });

  it('is never answered with anything but made or not made', () => {
    expect(processingInventorySchema.safeParse(['yes']).success).toBe(false);
    expect(processingInventorySchema.safeParse('made').success).toBe(false);
  });
});
