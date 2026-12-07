import { describe, expect, it } from 'vitest';
import { BLOCK_SECONDS, blockLayout, blocksBetween, HANDLE_FRAMES } from '../src/blocks.js';
import cases from './fixtures/timeline-cases.json' with { type: 'json' };

describe('blockLayout', () => {
  it('grows the blocks from two seconds to thirty and renders two frames of context', () => {
    expect(BLOCK_SECONDS).toEqual([2, 4, 8, 16, 30]);
    expect(HANDLE_FRAMES).toBe(2);
  });

  it('parts a media where the fixed cases say', () => {
    for (const { name, frames, fpsNum, fpsDen, bounds } of cases.blocks) {
      expect(blockLayout(frames, fpsNum, fpsDen), name).toEqual(bounds);
    }
  });
});

describe('blocksBetween', () => {
  it('names the blocks a stretch of the media touches', () => {
    for (const { name, frames, fpsNum, fpsDen, ranges } of cases.blocks) {
      const bounds = blockLayout(frames, fpsNum, fpsDen);

      for (const { start, end, blocks } of ranges) {
        expect(
          blocksBetween(bounds, start, end),
          `${name} — frames ${String(start)} to ${String(end)}`,
        ).toEqual(blocks);
      }
    }
  });
});
