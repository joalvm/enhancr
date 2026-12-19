import type { BackendRequest } from '@contracts';
import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import { BUSY_RETRY_MS } from '../../../src/main/services/processing-card';
import {
  accepted,
  blockEnds,
  closeProcessingHarness,
  createProcessingHarness,
  EXPORT,
  flush,
  orderOf,
  type ProcessingHarness,
  targetOf,
} from '../support/processing-harness';

/** Only the clock is held: streams, the disk and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

describe('the scheduler stopping an export', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }

    vi.useRealTimers();
  });

  function asked(): number[] {
    return (h?.asked ?? []).map((request) => request.index);
  }

  it('drops an export the backend does not have yet, and asks for nothing more of it', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0, 1]);

    await h.scheduler.exportProject(order);
    await flush();

    expect(h.scheduler.cancelExport()).toBe(true); // there was one to stop

    expect(heard.ended).toEqual([
      { ok: false, error: { code: 'cancelled', message: expect.any(String) } },
    ]);
    expect(h.states.at(-1)).toMatchObject({ pending: 0, active: { block: { index: 0 } } }); // the block on the card finishes

    await blockEnds(h, true);

    expect(asked()).toEqual([0]);
    expect(h.exported).toEqual([]);
    expect(h.states.at(-1)).toEqual({ done: 0, pending: 0, active: null, failure: null });
  });

  it('tells the backend to stop an export it is composing, ends it at once, and hears nothing more of it', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    h.scheduler.cancelExport();

    const stops = h.backend.requests.filter((request) => request.cmd === 'export.cancel');

    expect(stops.map((request) => request.payload)).toEqual([{ exportId: EXPORT }]);
    expect(heard.ended).toEqual([
      { ok: false, error: { code: 'cancelled', message: expect.any(String) } },
    ]);

    h.backend.emit({ type: 'export.done', exportId: EXPORT, ok: true });
    await flush();

    expect(heard.ended).toHaveLength(1); // what the backend says of it later changes nothing

    await h.scheduler.setTarget(targetOf([0]));

    expect(asked()).toEqual([0]); // the line is free at once
  });

  it('does not ask again for an export it stopped while the backend had not answered', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    let unanswered: BackendRequest | undefined;
    h = await createProcessingHarness({
      answer: (request, backend) => {
        if (request.cmd === 'export.run') {
          unanswered = request;
        } else {
          accepted(request, backend);
        }
      },
    });
    const { order, heard } = orderOf([]);

    await h.scheduler.exportProject(order);
    await flush();

    h.scheduler.cancelExport();
    h.backend.reply({
      id: unanswered?.id ?? 0,
      ok: false,
      error: { code: 'busy', message: 'The GPU is busy with other work — it finishes first' },
    });
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3);
    await flush();

    expect(heard.ended).toHaveLength(1);
    expect(h.exported).toHaveLength(1);
  });

  it('stops an export whose blocks the disk is still being asked about', async () => {
    h = await createProcessingHarness();
    const { order, heard } = orderOf([0]);

    const starting = h.scheduler.exportProject(order);
    h.scheduler.cancelExport();
    await starting;
    await flush();

    expect(heard.ended).toHaveLength(1);
    expect(h.asked).toEqual([]);

    await h.scheduler.setTarget(targetOf([0]));

    expect(asked()).toEqual([0]);
  });

  it('says there was none when there is no export to stop, and changes nothing', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0]));
    await flush();
    const before = h.states.at(-1);

    expect(h.scheduler.cancelExport()).toBe(false);

    expect(h.states.at(-1)).toBe(before);
    expect(h.backend.requests.map((request) => request.cmd)).toEqual(['blocks.process']);
  });
});
