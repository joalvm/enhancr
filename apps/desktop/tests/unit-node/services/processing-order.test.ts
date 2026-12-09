import type { BlockWanted, JobStep, ProcessingTarget, Project } from '@contracts';
import { describe, expect, it } from 'vitest';
import {
  blockKey,
  blocksOf,
  remaining,
  standing,
} from '../../../src/main/services/processing-order';

const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const FIRST = '11111111-2222-4333-8444-555555555555';
const SECOND = '22222222-2222-4222-8222-222222222222';

const MEDIA = {
  id: FIRST,
  path: 'C:/videos/first.mp4',
  name: 'first.mp4',
  width: 1920,
  height: 1080,
  fpsNum: 24,
  fpsDen: 1,
  frameCount: 240,
};

const STEPS: JobStep[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    kind: 'upscale',
    model: 'm',
    tiling: false,
    numStreams: 4,
  },
];

function wanted(media: string, index: number): BlockWanted {
  const item = media === FIRST ? MEDIA : { ...MEDIA, id: SECOND, path: 'C:/videos/second.mp4' };

  return {
    media,
    source: item.path,
    frameCount: item.frameCount,
    fpsNum: item.fpsNum,
    fpsDen: item.fpsDen,
    index,
  };
}

function target(blocks: BlockWanted[]): ProcessingTarget {
  return { project: PROJECT, steps: STEPS, blocks };
}

describe('blockKey', () => {
  it('names a block by its medium and its place in it: two media’s first blocks are not one', () => {
    expect(blockKey(wanted(FIRST, 0))).toBe(blockKey(wanted(FIRST, 0)));
    expect(blockKey(wanted(FIRST, 0))).not.toBe(blockKey(wanted(SECOND, 0)));
    expect(blockKey(wanted(FIRST, 0))).not.toBe(blockKey(wanted(FIRST, 1)));
  });
});

describe('remaining', () => {
  it('leaves out what is on disk, and keeps the rest in the order they were asked in', () => {
    const blocks = [wanted(FIRST, 0), wanted(FIRST, 1), wanted(SECOND, 0)];

    expect(remaining(target(blocks), [true, false, false], [])).toEqual({
      made: new Set([blockKey(blocks[0] as BlockWanted)]),
      queue: [blocks[1], blocks[2]],
    });
  });

  it('counts as made a block that ended well while the disk was being asked', () => {
    const blocks = [wanted(FIRST, 0), wanted(FIRST, 1)];
    const ended = blockKey(blocks[1] as BlockWanted);

    expect(remaining(target(blocks), [false, false], [ended])).toEqual({
      made: new Set([ended]),
      queue: [blocks[0]],
    });
  });

  it('asks once for a block the target names twice', () => {
    const blocks = [wanted(FIRST, 0), wanted(FIRST, 1), wanted(FIRST, 0)];

    expect(remaining(target(blocks), [false, false, false], []).queue).toEqual([
      blocks[0],
      blocks[1],
    ]);
  });
});

describe('standing', () => {
  const blocks = [wanted(FIRST, 0), wanted(FIRST, 1), wanted(SECOND, 0)];

  it('counts the target in two numbers: the blocks made of it, and those waiting to be asked', () => {
    // A block of another target that ended well is made, but it is not this target's to count.
    const made = new Set([blockKey(blocks[0] as BlockWanted), blockKey(wanted(SECOND, 3))]);

    expect(standing({ blocks, made, queue: [blocks[1] as BlockWanted] }, null, null)).toEqual({
      done: 1,
      pending: 1,
      active: null,
      failure: null,
    });
  });

  it('names the block the scheduler holds and how far it is, leaving it out of the waiting', () => {
    const held = { block: blocks[1] as BlockWanted, progress: 0.25 };

    expect(standing({ blocks, made: new Set(), queue: blocks }, held, null)).toEqual({
      done: 0,
      pending: 2,
      active: { block: { media: FIRST, index: 1 }, progress: 0.25 },
      failure: null,
    });
  });

  it('says of a scheduler with no target that nothing is made, nothing waits and nothing failed', () => {
    expect(standing({ blocks: [], made: new Set(), queue: [] }, null, null)).toEqual({
      done: 0,
      pending: 0,
      active: null,
      failure: null,
    });
  });

  it('carries the failure as it was given', () => {
    const failure = {
      block: { media: SECOND, index: 0 },
      error: { code: 'disk-space' as const, message: 'full' },
    };
    const state = standing({ blocks, made: new Set(), queue: [] }, null, failure);

    expect(state.failure).toEqual(failure);
  });
});

describe('blocksOf', () => {
  function project(...clips: { media: string; start: number; end: number }[]): Project {
    const other = { ...MEDIA, id: SECOND, path: 'C:/videos/second.mp4', name: 'second.mp4' };

    return {
      id: PROJECT,
      media: [MEDIA, other],
      canvas: { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 },
      tracks: [
        {
          kind: 'video',
          clips: clips.map((clip) => ({
            id: clip.media,
            mediaId: clip.media,
            sourceStart: clip.start,
            sourceEnd: clip.end,
            framing: { zoom: 1, x: 0, y: 0 },
          })),
        },
      ],
      steps: [],
      output: {
        directory: null,
        container: 'mkv',
        videoCodec: 'auto',
        quality: 18,
        hardwareEncoder: true,
      },
      createdAt: 1,
      updatedAt: 1,
    };
  }

  it('asks for every block a clip shows, in the order the timeline plays', () => {
    // 240 frames at 24 fps are cut into blocks of 48, 96 and 96 frames.
    const blocks = blocksOf(project({ media: FIRST, start: 10, end: 100 }));

    expect(blocks.map(blockKey)).toEqual([blockKey(wanted(FIRST, 0)), blockKey(wanted(FIRST, 1))]);
    expect(blocks[0]).toEqual(wanted(FIRST, 0));
  });

  it('asks once for a block two clips show, and keeps the timeline’s order across media', () => {
    const blocks = blocksOf(
      project(
        { media: FIRST, start: 10, end: 100 },
        { media: SECOND, start: 0, end: 30 },
        { media: FIRST, start: 90, end: 240 },
      ),
    );

    expect(blocks.map(blockKey)).toEqual([
      blockKey(wanted(FIRST, 0)),
      blockKey(wanted(FIRST, 1)),
      blockKey(wanted(SECOND, 0)),
      blockKey(wanted(FIRST, 2)),
    ]);
  });

  it('asks only for the blocks a clip reaches: one that starts past a block leaves it out', () => {
    const blocks = blocksOf(project({ media: FIRST, start: 100, end: 240 }));

    expect(blocks.map(blockKey)).toEqual([blockKey(wanted(FIRST, 1)), blockKey(wanted(FIRST, 2))]);
  });

  it('asks for nothing from a timeline without clips', () => {
    expect(blocksOf(project())).toEqual([]);
  });
});
