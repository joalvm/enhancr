import type { BackendRequest } from '@contracts';
import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import {
  closeProcessingHarness,
  createProcessingHarness,
  EXPORT,
  flush,
  orderOf,
  type ProcessingHarness,
} from '../support/processing-harness';

/** Only the clock is held: streams, the disk and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

const OUTPUT = { path: 'C:/out/clip.mkv', bytes: 1200 };
const FOREIGN = '99999999-9999-4999-8999-999999999999';

describe('what the scheduler hears of the export it asked for', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }

    vi.useRealTimers();
  });

  /** The backend says how the export it was asked for has ended. */
  async function exportEnds(): Promise<void> {
    h?.backend.emit({ type: 'export.done', exportId: EXPORT, ok: true, output: OUTPUT });
    await flush();
  }

  it('hears how the export ended in the same breath as the backend takes it', async () => {
    let askedFor: BackendRequest | undefined;
    h = await createProcessingHarness({ answer: (request) => (askedFor = request) });
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    const lines = [
      { id: askedFor?.id, ok: true, result: { accepted: true } },
      { type: 'export.stage', exportId: EXPORT, stage: 'render', label: 'Composing' },
      { type: 'export.done', exportId: EXPORT, ok: true, output: OUTPUT },
    ];

    h.backend.stdout.write(`${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
    await flush();

    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
    expect(h.states.at(-1)).toEqual({ done: 0, pending: 0, active: null, failure: null });
  });

  it('hears nothing of an export it did not ask for', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();
    const before = h.states.at(-1);

    h.backend.emit({ type: 'export.done', exportId: FOREIGN, ok: true });
    h.backend.emit({ type: 'block.done', blockId: EXPORT, ok: true }); // nor under a block's name
    await flush();

    expect(h.states.at(-1)).toBe(before);
    expect(heard.ended).toEqual([]);

    await exportEnds();

    expect(heard.ended).toEqual([{ ok: true, output: OUTPUT }]);
  });

  it('ends the export as failed when the backend goes away while composing it', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness();
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    h.backend.die(1);
    await flush();

    expect(heard.ended).toEqual([
      { ok: false, error: { code: 'disconnected', message: expect.any(String) } },
    ]);
  });

  it('ends the export as failed when the backend goes away while making one of its blocks', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0]);

    await h.scheduler.exportProject(order);
    await flush();

    h.backend.die(1);
    await flush();

    expect(heard.ended).toEqual([
      { ok: false, error: { code: 'disconnected', message: expect.any(String) } },
    ]);
    expect(h.exported).toEqual([]);
  });

  it('hears nothing of the export’s stage nor of its log lines: they are not how it goes for the line', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();
    const before = h.states.at(-1);

    h.backend.emit({ type: 'export.stage', exportId: EXPORT, stage: 'render', label: 'Composing' });
    h.backend.emit({ type: 'export.log', exportId: EXPORT, line: 'Composing' });
    await flush();

    expect(h.states.at(-1)).toBe(before);
    expect(heard.ended).toEqual([]);
  });
});
