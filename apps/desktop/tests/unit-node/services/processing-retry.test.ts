import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import { BUSY_RETRY_MS } from '../../../src/main/services/processing';
import {
  type Answer,
  accepted,
  busy,
  closeProcessingHarness,
  createProcessingHarness,
  flush,
  type ProcessingHarness,
  targetOf,
} from '../support/processing-harness';

/** Only the clock is held: streams, the disk and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

describe('the scheduler and a card it cannot have yet', () => {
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

  it('asks again every two seconds while the backend has no card for the block', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness({ answer: busy });
    await h.scheduler.setTarget(targetOf([0]));
    await flush();

    expect(asked()).toEqual([0]);
    expect(h.states.at(-1)).toMatchObject({
      active: { block: { index: 0 }, progress: 0 },
      failure: null,
    });

    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS - 1);
    expect(asked()).toEqual([0]);

    await vi.advanceTimersByTimeAsync(1);
    await flush();

    expect(asked()).toEqual([0, 0]);
    expect(h.asked[1]?.id).not.toBe(h.asked[0]?.id);
    expect(BUSY_RETRY_MS).toBe(2000);
  });

  it('takes the block once the backend has a card for it, after asking again', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    let free = false;
    const answer: Answer = (request, backend) =>
      free ? accepted(request, backend) : busy(request, backend);
    h = await createProcessingHarness({ answer });
    await h.scheduler.setTarget(targetOf([0]));

    free = true;
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS);
    await flush();
    h.backend.emit({ type: 'block.done', blockId: h.asked.at(-1)?.id ?? '', ok: true });
    await flush();

    expect(h.states.at(-1)).toEqual({ done: 1, pending: 0, active: null, failure: null });
  });

  it('waits for a backend that is not there yet, and asks for the block once it is', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness({ announce: false });
    await h.scheduler.setTarget(targetOf([0]));

    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS);
    await flush();

    expect(h.states.at(-1)).toMatchObject({ active: { block: { index: 0 } }, failure: null });
    expect(asked()).toEqual([]);

    h.backend.announce();
    await flush();
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS);
    await flush();

    expect(asked()).toEqual([0]);
  });

  it('lets go of a block that was only waiting for the card when the target changes', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness({ answer: busy });
    await h.scheduler.setTarget(targetOf([0, 1]));
    await flush();

    await h.scheduler.setTarget(targetOf([1]));
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3 - 1);
    await flush();

    expect(asked()).toEqual([0, 1, 1, 1]);
    expect(h.states.at(-1)?.active).toMatchObject({ block: { index: 1 } });
  });

  it('lets go of a block whose request the backend had not answered when the target changes', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness({ answer: busy });
    await h.scheduler.setTarget(targetOf([0, 1]));

    await h.scheduler.setTarget(targetOf([1]));
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 2 - 1);
    await flush();

    expect(asked()).toEqual([0, 1, 1]);
  });

  it('asks nothing more once disposed, though a block was waiting for the card', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness({ answer: busy });
    await h.scheduler.setTarget(targetOf([0]));
    await flush();
    expect(h.states.at(-1)?.active).toMatchObject({ block: { index: 0 } });

    h.scheduler.dispose();
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 5);
    await flush();

    expect(asked()).toEqual([0]);
  });
});
