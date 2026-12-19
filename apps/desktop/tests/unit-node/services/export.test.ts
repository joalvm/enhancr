import path from 'node:path';
import type { ExportState } from '@contracts';
import { recipeId } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import {
  blocksMade,
  closeExportHarness,
  createExportHarness,
  type ExportHarness,
  exportEnds,
} from '../support/export-harness';
import {
  blockEnds,
  flush,
  MEDIA,
  orderOf,
  PROJECT,
  projectOf,
  putOnDisk,
  targetOf,
} from '../support/processing-harness';

const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };
const NO_SPACE = { code: 'disk-space', message: 'The disk is full' } as const;
const FOREIGN = '99999999-9999-4999-8999-999999999999';

describe('exporting a project', () => {
  let h: ExportHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeExportHarness(h);
      h = undefined;
    }
  });

  function told(): ExportState | null | undefined {
    return h?.told.at(-1);
  }

  /** An export that needs no block: the backend is asked for it at once. */
  async function cuttingOnly(): Promise<string> {
    const state = await h?.exports.start({ ...projectOf(), steps: [] });

    return state?.id ?? '';
  }

  it('tells how the export stands from the moment it starts: first the blocks it needs', async () => {
    h = await createExportHarness();

    const starting = h.exports.start(projectOf());

    expect(h.told).toHaveLength(1); // said at once, before the disk is asked anything
    expect(h.told[0]).toMatchObject({ status: 'blocks', blocksDone: 0, blocksTotal: 3 });

    const state = await starting;

    expect(state).toMatchObject({
      status: 'blocks',
      stage: null,
      blocksDone: 0,
      blocksTotal: 3,
      progress: 0,
      output: null,
      error: null,
      whenDone: 'nothing',
    });
    expect(h.told.at(-1)).toBe(state);
    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });

  it('gives the backend the project as it stands and where each medium’s processed material lives', async () => {
    h = await createExportHarness();
    const project = projectOf();

    const { id } = await h.exports.start(project);
    await blocksMade(h);

    const recipe = await recipeId(project.steps);

    expect(h.exported).toEqual([
      {
        id,
        project: {
          ...project,
          output: { ...project.output, directory: path.join(h.root, 'outputs') },
        },
        processed: { [MEDIA]: path.join(h.root, PROJECT, 'processed', MEDIA, recipe) },
      },
    ]);
  });

  it('keeps the output folder the project names', async () => {
    h = await createExportHarness();

    await h.exports.start({
      ...projectOf(),
      steps: [],
      output: { ...projectOf().output, directory: 'D:/films' },
    });

    expect(h.exported[0]?.project.output.directory).toBe('D:/films');
  });

  it('asks for no block and names no folder when the project only cuts', async () => {
    h = await createExportHarness();

    const state = await h.exports.start({ ...projectOf(), steps: [] });

    expect(h.asked).toEqual([]);
    expect(h.exported[0]?.processed).toEqual({});
    expect(state).toMatchObject({ status: 'composing', blocksDone: 0, blocksTotal: 0 });
  });

  it('counts as made the blocks it needs that are already on disk, and leaves them alone', async () => {
    h = await createExportHarness();
    await putOnDisk(targetOf([1]), h.root, [1]);

    const state = await h.exports.start(projectOf());

    expect(state).toMatchObject({ status: 'blocks', blocksDone: 1, blocksTotal: 3 });
    expect(h.asked.map((request) => request.index)).toEqual([0]);

    await blocksMade(h);

    expect(h.asked.map((request) => request.index)).toEqual([0, 2]);
    expect(told()).toMatchObject({ status: 'composing', blocksDone: 3 });
  });

  it('tells how far composing is, and the stage the backend says', async () => {
    h = await createExportHarness();
    const id = await cuttingOnly();

    h.backend.emit({ type: 'export.stage', exportId: id, stage: 'render', label: 'Composing' });
    h.backend.emit({
      type: 'export.progress',
      exportId: id,
      frame: 24,
      totalFrames: 48,
      fps: 1,
      etaSeconds: 1,
    });
    await flush();

    expect(told()).toMatchObject({ status: 'composing', stage: 'render', progress: 0.5 });

    const composing = told();

    h.backend.emit({ type: 'export.stage', exportId: FOREIGN, stage: 'mux', label: 'Muxing' });
    h.backend.emit({
      type: 'export.progress',
      exportId: FOREIGN,
      frame: 48,
      totalFrames: 48,
      fps: 1,
      etaSeconds: 1,
    });
    await flush();

    expect(told()).toBe(composing); // another export's news is not this export's
  });

  it('ends well with the file the backend wrote, and hears nothing of it from then on', async () => {
    h = await createExportHarness();
    const id = await cuttingOnly();

    h.backend.emit({ type: 'export.stage', exportId: id, stage: 'render', label: 'Composing' });
    await flush();
    expect(told()).toMatchObject({ stage: 'render' });

    await exportEnds(h, { ok: true, output: OUTPUT });
    const over = told();

    expect(h.after).toEqual([]); // nothing was asked for the end

    expect(over).toEqual({
      id,
      status: 'done',
      stage: null,
      blocksDone: 0,
      blocksTotal: 0,
      progress: 1,
      output: OUTPUT,
      error: null,
      whenDone: 'nothing',
    });

    h.backend.emit({
      type: 'export.progress',
      exportId: id,
      frame: 1,
      totalFrames: 2,
      fps: 1,
      etaSeconds: 1,
    });

    expect(told()).toBe(over);
  });

  it('ends failed with the reason when the backend could not make the file', async () => {
    h = await createExportHarness();
    await cuttingOnly();

    await exportEnds(h, { ok: false, error: NO_SPACE });

    expect(told()).toMatchObject({ status: 'failed', stage: null, output: null, error: NO_SPACE });
  });

  it('ends failed with the reason when a block it needs cannot be made', async () => {
    h = await createExportHarness();
    await h.exports.start(projectOf());

    await blockEnds(h, false, NO_SPACE);

    expect(told()).toMatchObject({ status: 'failed', blocksDone: 0, error: NO_SPACE });
    expect(h.exported).toEqual([]);
  });

  it('refuses a second export while one is under way, and takes one once the one before is over', async () => {
    h = await createExportHarness();
    const first = await h.exports.start({ ...projectOf(), steps: [] });

    await expect(h.exports.start(projectOf())).rejects.toThrow('An export is already under way');

    expect(h.exports.state()).toMatchObject({ id: first.id, status: 'composing' }); // left as it was

    await exportEnds(h, { ok: true, output: OUTPUT });

    expect(h.told.at(-1)).toMatchObject({ id: first.id, status: 'done' });

    const second = await h.exports.start({ ...projectOf(), steps: [] });

    expect(second.id).not.toBe(first.id);
    expect(h.exported).toHaveLength(2);
  });

  it('ends failed, with the reason, when the line cannot take the export', async () => {
    h = await createExportHarness();
    await h.scheduler.exportProject(orderOf([0]).order);
    await flush();

    await expect(h.exports.start(projectOf())).rejects.toThrow('An export is already in the line');

    expect(told()).toMatchObject({
      status: 'failed',
      error: { code: 'unknown', message: 'An export is already in the line' },
    });
  });

  it('gives whoever asks the state it last gave', async () => {
    h = await createExportHarness();
    await cuttingOnly();

    expect(h.exports.state()).toBe(told());
  });
});
