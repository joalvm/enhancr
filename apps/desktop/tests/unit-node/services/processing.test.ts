import path from 'node:path';
import { blockRequestSchema, type JobStep, recipeId } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import {
  closeProcessingHarness,
  createProcessingHarness,
  flush,
  MEDIA,
  type ProcessingHarness,
  putOnDisk,
  targetOf,
} from '../support/processing-harness';

const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const OTHER_CHAIN: JobStep[] = [
  {
    id: '66666666-6666-4666-8666-666666666666',
    kind: 'interpolate',
    model: 'rife-4.26',
    multiplier: 2,
    sceneDetection: false,
    sceneThreshold: 0.18,
    numStreams: 4,
  },
];

describe('the scheduler making a target', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }
  });

  it('asks for the blocks one at a time, in the order the target names them', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1, 2]));
    await flush();

    expect(h.asked.map((request) => request.index)).toEqual([0]);
    expect(h.states.at(-1)).toEqual({
      done: 0,
      pending: 2,
      active: { block: { media: MEDIA, index: 0 }, progress: 0 },
      failure: null,
    });

    h.backend.emit({
      type: 'block.progress',
      blockId: h.asked[0]?.id ?? '',
      frame: 24,
      totalFrames: 48,
      fps: 12,
      etaSeconds: 1,
    });

    expect(h.states.at(-1)?.active).toEqual({
      block: { media: MEDIA, index: 0 },
      progress: 0.5,
    });

    await ends(h, true);
    expect(h.asked.map((request) => request.index)).toEqual([0, 1]);
    expect(h.states.at(-1)).toMatchObject({ done: 1, pending: 1, active: { block: { index: 1 } } });

    await ends(h, true);
    await ends(h, true);

    expect(h.asked.map((request) => request.index)).toEqual([0, 1, 2]);
    expect(h.states.at(-1)).toEqual({ done: 3, pending: 0, active: null, failure: null });
  });

  it('leaves alone the blocks whose manifest is on disk, and counts them as made', async () => {
    h = await createProcessingHarness();
    await putOnDisk(targetOf([1]), h.root, [1]);

    await h.scheduler.setTarget(targetOf([0, 1, 2]));

    expect(h.asked.map((request) => request.index)).toEqual([0]);
    expect(h.states.at(-1)).toMatchObject({ done: 1, pending: 1 });
  });

  it('keeps a medium’s material apart under its project, in a folder named by its chain', async () => {
    h = await createProcessingHarness();
    const target = targetOf([0]);

    await h.scheduler.setTarget(target);

    const recipe = await recipeId(target.steps);

    expect(h.asked[0]?.folder).toBe(path.join(h.root, PROJECT, 'processed', MEDIA, recipe));
    expect(h.asked[0]).toMatchObject({ steps: target.steps, recipe, index: 0 });
    expect(blockRequestSchema.safeParse(h.asked[0]).success).toBe(true);
  });

  it('does not let a block made by another chain stand in for it', async () => {
    h = await createProcessingHarness();
    await putOnDisk({ ...targetOf([0]), steps: OTHER_CHAIN }, h.root, [0]);

    await h.scheduler.setTarget(targetOf([0]));

    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });
});

/** The backend says how the block it was asked for last has ended. */
async function ends(h: ProcessingHarness, ok: boolean): Promise<void> {
  const id = h.asked.at(-1)?.id;

  if (id === undefined) {
    throw new Error('The backend was asked for no block');
  }

  h.backend.emit({ type: 'block.done', blockId: id, ok });
  await flush();
}
