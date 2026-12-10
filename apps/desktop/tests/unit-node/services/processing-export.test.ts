import type { JobStep } from '@contracts';
import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import { BUSY_RETRY_MS } from '../../../src/main/services/processing-card';
import {
  type Answer,
  accepted,
  blockEnds,
  busy,
  closeProcessingHarness,
  createProcessingHarness,
  EXPORT,
  flush,
  orderOf,
  type ProcessingHarness,
  putOnDisk,
  targetOf,
} from '../support/processing-harness';

/** Only the clock is held: streams, the disk and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };
const WHY = { code: 'not-found', message: 'Block 1 of clip.mp4 is not processed yet' } as const;

/** The backend refuses an export, the way it does when a block the project needs is missing; it takes blocks. */
const refusesExport: Answer = (request, backend) => {
  if (request.cmd === 'export.run') {
    backend.reply({ id: request.id, ok: false, error: WHY });
  } else {
    accepted(request, backend);
  }
};

describe('the scheduler making an export', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }

    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function asked(): number[] {
    return (h?.asked ?? []).map((request) => request.index);
  }

  /** The backend says the export it was asked for ended well. */
  async function exportEnds(): Promise<void> {
    h?.backend.emit({ type: 'export.done', exportId: EXPORT, ok: true, output: OUTPUT });
    await flush();
  }

  it('makes the blocks the export needs first, and asks for the export once the last is made', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0, 1]);

    await h.scheduler.exportProject(order);
    await flush();

    expect(asked()).toEqual([0]);
    expect(h.exported).toEqual([]);
    expect(heard.progress).toEqual([[0, 2]]);

    await blockEnds(h, true);

    expect(asked()).toEqual([0, 1]);
    expect(heard.progress).toEqual([
      [0, 2],
      [1, 2],
    ]);

    await blockEnds(h, true);

    expect(h.exported).toEqual([order.request]);
    expect(heard.progress.at(-1)).toEqual([2, 2]);
    expect(h.states.at(-1)).toEqual({ done: 2, pending: 0, active: null, failure: null });
    expect(heard.ended).toEqual([]);

    await exportEnds();

    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
  });

  it('leaves alone the blocks the export needs that are already on disk', async () => {
    h = await createProcessingHarness();
    await putOnDisk(targetOf([0]), h.root, [0]);
    const { order, heard } = orderOf([0, 1]);

    await h.scheduler.exportProject(order);

    expect(asked()).toEqual([1]);
    expect(heard.progress).toEqual([[1, 2]]);
  });

  it('asks for the export at once when it needs no block', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);

    expect(h.exported).toEqual([order.request]);
    expect(heard.progress).toEqual([[0, 0]]);
    expect(h.states.at(-1)).toEqual({ done: 0, pending: 0, active: null, failure: null });
  });

  it('refuses a target while an export is in the line, and takes one once the export is over', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0]);

    await h.scheduler.exportProject(order);
    await flush();

    await expect(h.scheduler.setTarget(targetOf([1]))).rejects.toThrow(/export/i);
    expect(asked()).toEqual([0]);

    await blockEnds(h, true);
    await exportEnds();
    await h.scheduler.setTarget(targetOf([1]));

    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
    expect(asked()).toEqual([0, 1]);
  });

  it('refuses a second export while one is in the line', async () => {
    h = await createProcessingHarness();
    await h.scheduler.exportProject(orderOf([0]).order);
    await flush();

    await expect(h.scheduler.exportProject(orderOf([1]).order)).rejects.toThrow(/export/i);
    expect(asked()).toEqual([0]);
  });

  it('gives the line back when the blocks of an export cannot be looked for on disk', async () => {
    h = await createProcessingHarness();
    const { order } = orderOf([0]);
    const { project } = order.request;
    // No chain can be named for a step of it: the disk cannot be asked about its blocks.
    const nameless = { ...project.steps[0], model: '' } as unknown as JobStep;
    const broken = {
      ...order,
      request: { ...order.request, project: { ...project, steps: [nameless] } },
    };

    await expect(h.scheduler.exportProject(broken)).rejects.toThrow();

    await h.scheduler.setTarget(targetOf([0]));

    expect(asked()).toEqual([0]);
  });

  it('changes nothing when stopped while an export is in the line: the line is the export’s', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0, 1]);

    await h.scheduler.exportProject(order);
    await flush();
    const before = h.states.at(-1);

    expect(h.scheduler.stop()).toEqual(before);
    expect(h.states.at(-1)).toBe(before);

    await blockEnds(h, true);
    await blockEnds(h, true);

    expect(h.exported).toEqual([order.request]);
    expect(heard.ended).toEqual([]);
  });

  it('ends the export with the reason when a block it needs cannot be made, and asks for nothing more', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0, 1]);

    await h.scheduler.exportProject(order);
    await flush();

    await blockEnds(h, false, { code: 'disk-space', message: 'The disk is full' });

    expect(heard.ended).toEqual([
      { ok: false, error: { code: 'disk-space', message: 'The disk is full' } },
    ]);
    expect(h.states.at(-1)).toEqual({ done: 0, pending: 0, active: null, failure: null });
    expect(h.exported).toEqual([]);

    await h.scheduler.setTarget(targetOf([0]));

    expect(asked()).toEqual([0, 0]); // the line is the renderer’s again
  });

  it('goes on with the export when a block of the line before it fails: only its own blocks end it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0]));
    const { order, heard } = orderOf([1]);

    await h.scheduler.exportProject(order);
    await flush();
    await blockEnds(h, false, { code: 'gpu-memory', message: 'out of memory' });

    expect(heard.ended).toEqual([]);
    expect(asked()).toEqual([0, 1]);

    await blockEnds(h, true);
    await exportEnds();

    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
  });

  it('ends the export as failed when the backend refuses it, with the reason it gave', async () => {
    h = await createProcessingHarness({ answer: refusesExport });
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    expect(heard.ended).toEqual([{ ok: false, error: WHY }]);
    expect(h.states.at(-1)).toEqual({ done: 0, pending: 0, active: null, failure: null });
  });

  it('asks again for the export while the backend has no card for it, under the same id', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    let free = false;
    h = await createProcessingHarness({
      answer: (request, backend) => {
        if (request.cmd === 'export.run' && !free) {
          busy(request, backend);
        } else {
          accepted(request, backend);
        }
      },
    });
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    expect(h.exported.map((request) => request.id)).toEqual([EXPORT]);

    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 2);
    await flush();

    expect(h.exported.map((request) => request.id)).toEqual([EXPORT, EXPORT, EXPORT]);

    free = true;
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS);
    await flush();
    await exportEnds();

    expect(h.exported).toHaveLength(4);
    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
  });
});
