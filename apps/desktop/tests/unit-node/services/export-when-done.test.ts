import { afterEach, describe, expect, it } from 'vitest';
import {
  closeExportHarness,
  createExportHarness,
  type ExportHarness,
  exportEnds,
} from '../support/export-harness';
import { projectOf } from '../support/processing-harness';

const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };

describe('what happens once an export ends', () => {
  let h: ExportHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeExportHarness(h);
      h = undefined;
    }
  });

  it('is refused while nothing is being exported', async () => {
    h = await createExportHarness();
    const { exports } = h;

    expect(() => exports.setWhenDone('quit')).toThrow(/export/i);

    await exports.start({ ...projectOf(), steps: [] });
    await exportEnds(h, { ok: true, output: OUTPUT });

    expect(() => exports.setWhenDone('quit')).toThrow(/export/i);
  });

  it('is told in the state, happens once the export ends well, and is forgotten', async () => {
    h = await createExportHarness();
    await h.exports.start({ ...projectOf(), steps: [] });

    expect(h.exports.setWhenDone('sleep')).toMatchObject({ whenDone: 'sleep' });
    expect(h.told.at(-1)).toMatchObject({ whenDone: 'sleep' });

    await exportEnds(h, { ok: true, output: OUTPUT });

    expect(h.after).toEqual(['sleep']);
    expect(h.told.at(-1)).toMatchObject({ status: 'done', whenDone: 'nothing' });
  });

  it('happens when the export fails by itself, but never when it was stopped', async () => {
    h = await createExportHarness();
    await h.exports.start({ ...projectOf(), steps: [] });
    h.exports.setWhenDone('shutdown');
    await exportEnds(h, { ok: false, error: { code: 'disk-space', message: 'The disk is full' } });

    await h.exports.start({ ...projectOf(), steps: [] });
    h.exports.setWhenDone('shutdown');
    h.exports.cancel();

    expect(h.after).toEqual(['shutdown']);
  });

  it('does not happen while other work is still running', async () => {
    h = await createExportHarness({ busy: true });
    await h.exports.start({ ...projectOf(), steps: [] });
    h.exports.setWhenDone('quit');
    await exportEnds(h, { ok: true, output: OUTPUT });

    expect(h.after).toEqual([]);
    expect(h.told.at(-1)).toMatchObject({ status: 'done', whenDone: 'nothing' });
  });
});
