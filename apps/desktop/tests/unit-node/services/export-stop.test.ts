import { afterEach, describe, expect, it } from 'vitest';
import {
  closeExportHarness,
  createExportHarness,
  type ExportHarness,
  exportEnds,
} from '../support/export-harness';
import { blockEnds, flush, projectOf } from '../support/processing-harness';

const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };

describe('stopping an export', () => {
  let h: ExportHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeExportHarness(h);
      h = undefined;
    }
  });

  function told() {
    return h?.told.at(-1);
  }

  it('ends it at once while the backend composes it, and hears nothing more of it', async () => {
    h = await createExportHarness();
    const { id } = await h.exports.start({ ...projectOf(), steps: [] });

    expect(h.exports.cancel()).toMatchObject({
      id,
      status: 'cancelled',
      stage: null,
      output: null,
      error: { code: 'cancelled', message: expect.any(String) },
    });

    await exportEnds(h, { ok: true, output: OUTPUT });

    expect(h.backend.commands()).toEqual(['export.run', 'export.cancel']);
    expect(h.backend.requests[1]?.payload).toEqual({ exportId: id });
    expect(told()).toMatchObject({ status: 'cancelled', output: null });
  });

  it('drops it while its blocks are still being made; the block on the card finishes', async () => {
    h = await createExportHarness();
    await h.exports.start(projectOf());

    h.exports.cancel();
    await flush();
    await blockEnds(h, true);

    expect(h.asked.map((request) => request.index)).toEqual([0]);
    expect(h.exported).toEqual([]);
    expect(h.backend.commands()).toEqual(['blocks.process']);
    expect(told()).toMatchObject({ status: 'cancelled', blocksDone: 0, blocksTotal: 3 });
  });

  it('stops an export that has not reached the line yet, and nothing is asked for it', async () => {
    h = await createExportHarness();

    const starting = h.exports.start(projectOf());
    h.exports.cancel();
    await starting;
    await flush();

    expect(told()).toMatchObject({ status: 'cancelled', blocksTotal: 3 });
    expect(h.asked).toEqual([]);
    expect(h.exported).toEqual([]);
  });

  it('changes nothing when there is no export to stop', async () => {
    h = await createExportHarness();

    expect(h.exports.cancel()).toBeNull();
    expect(h.told).toEqual([]);
    expect(h.backend.requests).toEqual([]);
  });
});
