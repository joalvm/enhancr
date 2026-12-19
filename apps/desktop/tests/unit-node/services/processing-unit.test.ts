import path from 'node:path';
import type { ExportRequest } from '@contracts';
import { describe, expect, it } from 'vitest';
import type { Material } from '../../../src/main/services/processing-material';
import {
  askingOf,
  type Ended,
  idOf,
  type Said,
  saidOf,
  type Unit,
} from '../../../src/main/services/processing-unit';
import { EXPORT, MEDIA, orderOf } from '../support/processing-harness';

const MATERIAL: Material = {
  steps: [],
  recipe: 'recipe',
  folder: 'C:/projects/one/processed',
};
const BLOCK: Unit = {
  kind: 'block',
  block: {
    media: MEDIA,
    source: 'C:/videos/clip.mp4',
    frameCount: 240,
    fpsNum: 24,
    fpsDen: 1,
    index: 1,
  },
};
const EXPORTING: Unit = { kind: 'export', order: orderOf([]).order };
const REQUEST: ExportRequest = EXPORTING.order.request;
const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };

describe('idOf', () => {
  it('speaks of an export by the id it brings, and of a block by a new one each time', () => {
    expect(idOf(EXPORTING)).toBe(EXPORT);
    expect(idOf(BLOCK)).not.toBe(idOf(BLOCK));
    expect(idOf(BLOCK)).not.toBe(EXPORT);
  });
});

describe('askingOf', () => {
  it('asks for a block with the block: the chain it goes through and where its material goes', () => {
    expect(askingOf(BLOCK, 'block-1', MATERIAL)).toEqual({
      cmd: 'blocks.process',
      payload: {
        block: {
          id: 'block-1',
          source: 'C:/videos/clip.mp4',
          frameCount: 240,
          fpsNum: 24,
          fpsDen: 1,
          index: 1,
          steps: [],
          recipe: 'recipe',
          folder: path.join('C:/projects/one/processed', MEDIA, 'recipe'),
        },
      },
    });
  });

  it('asks for an export with the export as it was given, and nothing of main’s own', () => {
    expect(askingOf(EXPORTING, EXPORT, MATERIAL)).toEqual({
      cmd: 'export.run',
      payload: { export: REQUEST },
    });
  });
});

describe('saidOf', () => {
  const nothing: Said | null = null;

  it('says how far the unit is, as the backend counts it', () => {
    expect(
      saidOf(
        { type: 'block.progress', blockId: 'b', frame: 24, totalFrames: 48, fps: 1, etaSeconds: 1 },
        BLOCK,
        'b',
      ),
    ).toEqual({ howFar: 0.5 });
    expect(
      saidOf(
        {
          type: 'export.progress',
          exportId: EXPORT,
          frame: 3,
          totalFrames: 2,
          fps: 1,
          etaSeconds: 1,
        },
        EXPORTING,
        EXPORT,
      ),
    ).toEqual({ howFar: 1 });
    expect(
      saidOf(
        { type: 'block.progress', blockId: 'b', frame: 0, totalFrames: 0, fps: 1, etaSeconds: 1 },
        BLOCK,
        'b',
      ),
    ).toEqual({ howFar: 0 });
  });

  it('says how the unit ended: with the file it wrote, or with why there is none', () => {
    const wrote: Ended = { ok: true, output: OUTPUT };
    const full = { code: 'disk-space', message: 'full' } as const;
    const failed: Ended = { ok: false, error: full };

    expect(
      saidOf(
        { type: 'export.done', exportId: EXPORT, ok: true, output: OUTPUT },
        EXPORTING,
        EXPORT,
      ),
    ).toEqual({ ended: wrote });
    expect(saidOf({ type: 'block.done', blockId: 'b', ok: true }, BLOCK, 'b')).toEqual({
      ended: { ok: true, output: null },
    });
    expect(
      saidOf({ type: 'block.done', blockId: 'b', ok: false, error: full }, BLOCK, 'b'),
    ).toEqual({ ended: failed });
    expect(saidOf({ type: 'export.done', exportId: EXPORT, ok: false }, EXPORTING, EXPORT)).toEqual(
      {
        ended: {
          ok: false,
          error: { code: 'unknown', message: 'The backend said it failed without saying why' },
        },
      },
    );
  });

  it('says nothing of another unit, of the other kind, nor of a stage or a log line', () => {
    expect(saidOf({ type: 'block.done', blockId: 'other', ok: true }, BLOCK, 'b')).toBe(nothing);
    expect(saidOf({ type: 'export.done', exportId: EXPORT, ok: true }, BLOCK, 'b')).toBe(nothing);
    expect(saidOf({ type: 'block.done', blockId: EXPORT, ok: true }, EXPORTING, EXPORT)).toBe(
      nothing,
    );
    expect(
      saidOf(
        { type: 'export.stage', exportId: EXPORT, stage: 'render', label: 'Composing' },
        EXPORTING,
        EXPORT,
      ),
    ).toBe(nothing);
    expect(saidOf({ type: 'export.log', exportId: EXPORT, line: 'Saved' }, EXPORTING, EXPORT)).toBe(
      nothing,
    );
    expect(saidOf({ type: 'ready', protocol: 1 }, EXPORTING, EXPORT)).toBe(nothing);
  });
});
