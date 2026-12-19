import type { ProcessingState } from '@contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeProcessingHarness,
  createProcessingHarness,
  flush,
  MEDIA,
  type ProcessingHarness,
  putOnDisk,
  targetOf,
} from '../support/processing-harness';

describe('the scheduler and a target that changes', () => {
  let h: ProcessingHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      await closeProcessingHarness(h);
      h = undefined;
    }

    vi.restoreAllMocks();
  });

  function last(): ProcessingState {
    const state = h?.states.at(-1);

    if (state === undefined) {
      throw new Error('The scheduler has said nothing');
    }

    return state;
  }

  function asked(): number[] {
    return (h?.asked ?? []).map((request) => request.index);
  }

  /** The backend says how the first block it was asked for has ended. */
  async function firstEnded(ok: boolean): Promise<void> {
    h?.backend.emit({ type: 'block.done', blockId: h.asked[0]?.id ?? '', ok });
    await flush();
  }

  it('takes the target away when stopped: nothing more is asked, and the block on the card finishes', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1, 2]));

    expect(h.scheduler.stop()).toEqual({
      done: 0,
      pending: 0,
      active: { block: { media: MEDIA, index: 0 }, progress: 0 },
      failure: null,
    });

    await firstEnded(true);

    expect(last()).toEqual({ done: 0, pending: 0, active: null, failure: null });
    expect(asked()).toEqual([0]);
  });

  it('follows the new target once the block on the card ends, and never makes a block twice', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1, 2]));

    await h.scheduler.setTarget(targetOf([0, 1]));

    expect(last()).toEqual({
      done: 0,
      pending: 1,
      active: { block: { media: MEDIA, index: 0 }, progress: 0 },
      failure: null,
    });

    await firstEnded(true);

    expect(asked()).toEqual([0, 1]);
    expect(last()).toMatchObject({ done: 1, pending: 0, active: { block: { index: 1 } } });

    h.backend.emit({ type: 'block.done', blockId: h.asked[1]?.id ?? '', ok: true });

    expect(last()).toEqual({ done: 2, pending: 0, active: null, failure: null });
    expect(asked()).toEqual([0, 1]);
  });

  it('does not ask again for a block that ended well while the disk was being asked', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));

    const setting = h.scheduler.setTarget(targetOf([0, 1, 2]));
    h.backend.emit({ type: 'block.done', blockId: h.asked[0]?.id ?? '', ok: true });
    await setting;
    await flush();

    expect(asked()).toEqual([0, 1]);
    expect(last()).toMatchObject({ done: 1, active: { block: { index: 1 } } });
  });

  it('starts nothing of the target before once another is on its way, even when the card frees meanwhile', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));

    const setting = h.scheduler.setTarget(targetOf([5]));
    h.backend.emit({ type: 'block.done', blockId: h.asked[0]?.id ?? '', ok: true });
    await setting;
    await flush();

    expect(asked()).toEqual([0, 5]);
    expect(last()).toMatchObject({ done: 0, active: { block: { index: 5 } } });
  });

  it('goes on with the new target when a block it no longer asks for fails, and says so in the log', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));

    await h.scheduler.setTarget(targetOf([2]));
    h.backend.emit({
      type: 'block.done',
      blockId: h.asked[0]?.id ?? '',
      ok: false,
      error: { code: 'gpu-memory', message: 'out of memory' },
    });

    expect(last()).toEqual({
      done: 0,
      pending: 0,
      active: { block: { media: MEDIA, index: 2 }, progress: 0 },
      failure: null,
    });
    expect(asked()).toEqual([0, 2]);
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0])).toContain('gpu-memory');
  });

  it('stops the target that still asks for the block that failed on the card', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));

    await h.scheduler.setTarget(targetOf([0]));
    h.backend.emit({
      type: 'block.done',
      blockId: h.asked[0]?.id ?? '',
      ok: false,
      error: { code: 'disk-space', message: 'full' },
    });

    expect(last()).toMatchObject({
      pending: 0,
      active: null,
      failure: { block: { index: 0 }, error: { code: 'disk-space' } },
    });
  });

  it('forgets the failure of the target before once another target comes, and asks for the block again', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));
    h.backend.emit({
      type: 'block.done',
      blockId: h.asked[0]?.id ?? '',
      ok: false,
      error: { code: 'disk-space', message: 'full' },
    });

    await h.scheduler.setTarget(targetOf([0]));

    expect(last()).toEqual({
      done: 0,
      pending: 0,
      active: { block: { media: MEDIA, index: 0 }, progress: 0 },
      failure: null,
    });
    expect(asked()).toEqual([0, 0]);
  });

  it('answers for each block of a target, in its order, whether it is already on disk', async () => {
    h = await createProcessingHarness();
    const target = targetOf([0, 1, 2]);
    await putOnDisk(target, h.root, [1]);

    expect(await h.scheduler.inventory(target)).toEqual([false, true, false]);
    expect(h.states).toEqual([]);
    expect(asked()).toEqual([]);
  });

  it('gives whoever asks the state it last gave', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0]));

    expect(h.scheduler.state()).toBe(last());
  });

  it('lets only the newest of two targets stand', async () => {
    h = await createProcessingHarness();

    await Promise.all([
      h.scheduler.setTarget(targetOf([0, 1, 2])),
      h.scheduler.setTarget(targetOf([5])),
    ]);

    expect(asked()).toEqual([5]);
    expect(last()).toMatchObject({ done: 0, pending: 0, active: { block: { index: 5 } } });
  });

  it('forgets the failure once the target is taken away', async () => {
    h = await createProcessingHarness();
    await h.scheduler.setTarget(targetOf([0, 1]));
    h.backend.emit({
      type: 'block.done',
      blockId: h.asked[0]?.id ?? '',
      ok: false,
      error: { code: 'disk-space', message: 'full' },
    });

    expect(last()).toMatchObject({ failure: { block: { index: 0 } } });
    expect(h.scheduler.stop()).toEqual({ done: 0, pending: 0, active: null, failure: null });
  });
});
