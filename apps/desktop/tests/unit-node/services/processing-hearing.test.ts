import type { BackendRequest } from '@contracts';
import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import {
  closeProcessingHarness,
  createProcessingHarness,
  flush,
  MEDIA,
  type ProcessingHarness,
  targetOf,
} from '../support/processing-harness';

/** Only the clock is held: streams, the disk and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

describe('what the scheduler hears of the block it asked for', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }

    vi.useRealTimers();
  });

  /** The backend says how the block it was asked for last has ended. */
  async function ends(ok: boolean, error?: { code: 'disk-space' | 'cancelled'; message: string }) {
    const id = h?.asked.at(-1)?.id;

    if (id === undefined) {
      throw new Error('The backend was asked for no block');
    }

    h?.backend.emit(
      error === undefined
        ? { type: 'block.done', blockId: id, ok }
        : { type: 'block.done', blockId: id, ok, error },
    );
    await flush();
  }

  it('hears what is said of a block in the same breath as the backend takes it', async () => {
    let asked: BackendRequest | undefined;
    h = await createProcessingHarness({ answer: (request) => (asked = request) });
    await h.scheduler.setTarget(targetOf([0, 1]));
    await flush();

    const reply = { id: asked?.id, ok: true, result: { accepted: true } };
    const block = h.asked[0]?.id ?? '';
    const lines = [
      reply,
      {
        type: 'block.progress',
        blockId: block,
        frame: 1,
        totalFrames: 2,
        fps: null,
        etaSeconds: null,
      },
      { type: 'block.done', blockId: block, ok: true },
    ];

    h.backend.stdout.write(`${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
    await flush();

    expect(h.asked.map((request) => request.index)).toEqual([0, 1]);
    expect(h.states.at(-1)).toMatchObject({ done: 1, pending: 0, active: { block: { index: 1 } } });
  });

  it('stops with the reason when a block fails, and starts nothing more', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1, 2]));

    await ends(false, { code: 'disk-space', message: 'The disk is full' });

    expect(h.states.at(-1)).toEqual({
      done: 0,
      pending: 2,
      active: null,
      failure: {
        block: { media: MEDIA, index: 0 },
        error: { code: 'disk-space', message: 'The disk is full' },
      },
    });
    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });

  it('hears nothing of a block it did not ask for', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0]));
    await flush();
    const before = h.states.at(-1);
    const foreign = '99999999-9999-4999-8999-999999999999';

    h.backend.emit({
      type: 'block.progress',
      blockId: foreign,
      frame: 1,
      totalFrames: 2,
      fps: null,
      etaSeconds: null,
    });
    h.backend.emit({
      type: 'block.done',
      blockId: foreign,
      ok: false,
      error: { code: 'cancelled', message: 'stopped' },
    });
    await flush();

    expect(h.states.at(-1)).toBe(before);
    expect(h.asked.map((request) => request.index)).toEqual([0]);
  });

  it('fails the block on the card when the backend that was making it goes away', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));
    await flush();

    h.backend.die(1);
    await flush();

    expect(h.states.at(-1)).toMatchObject({
      active: null,
      failure: { block: { index: 0 }, error: { code: 'disconnected' } },
    });
  });

  it('says nothing more once disposed, though the backend speaks late', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    let unanswered: BackendRequest | undefined;
    h = await createProcessingHarness({ answer: (request) => (unanswered = request) });
    await h.scheduler.setTarget(targetOf([0]));
    await flush();
    const before = h.states.at(-1);

    h.scheduler.dispose();
    h.backend.reply({
      id: unanswered?.id ?? 0,
      ok: false,
      error: { code: 'busy', message: 'The GPU is busy with other work — it finishes first' },
    });
    h.backend.emit({ type: 'block.done', blockId: h.asked[0]?.id ?? '', ok: true });
    h.backend.die(1);
    await flush();

    expect(h.states.at(-1)).toBe(before);
  });
});
