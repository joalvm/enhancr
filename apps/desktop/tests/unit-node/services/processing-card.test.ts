import { afterEach, describe, expect, type FakeTimersConfig, it, vi } from 'vitest';
import {
  BUSY_RETRY_MS,
  CardHolder,
  type CardLine,
} from '../../../src/main/services/processing-card';
import type { Material } from '../../../src/main/services/processing-material';
import {
  type Answer,
  accepted,
  busy,
  clientOf,
  EXPORT,
  flush,
  orderOf,
  wanted,
} from '../support/processing-harness';
import { ScriptedBackend } from '../support/scripted-backend';

/** Only the clock is held: streams and promises still run for real. */
const HOLD_THE_CLOCK: FakeTimersConfig = { toFake: ['setTimeout', 'clearTimeout'] };

const MATERIAL: Material = { steps: [], recipe: 'recipe', folder: 'C:/projects/one/processed' };
const BLOCK = { kind: 'block', block: wanted(1) } as const;
const LOST = { ok: false, error: { code: 'disconnected', message: expect.any(String) } };

describe('the line’s place on the card', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A card over a backend that is up and answers as told, and a line that only records what is asked of it. */
  async function place(answer: Answer = accepted) {
    const backend = new ScriptedBackend({ announce: true, onRequest: answer });
    const client = clientOf(backend);
    const line = {
      mayStart: vi.fn<CardLine['mayStart']>(() => true),
      next: vi.fn<CardLine['next']>(() => null),
      wants: vi.fn<CardLine['wants']>(() => true),
      moved: vi.fn<CardLine['moved']>(),
      settled: vi.fn<CardLine['settled']>(),
    };
    const card = new CardHolder({ pipeline: client, line });

    client.start();
    await flush();

    return { backend, line, card };
  }

  /** The ids the backend was asked for blocks under, in order. */
  function askedIds(backend: ScriptedBackend): string[] {
    return backend.requests
      .filter((request) => request.cmd === 'blocks.process')
      .map((request) => String((request.payload.block as { id: string }).id));
  }

  it('asks the backend for the next unit of the line, under an id of its own, and tells the line it moved', async () => {
    const { backend, line, card } = await place();
    line.next.mockReturnValue(BLOCK);

    card.takeNext(MATERIAL);
    await flush();

    expect(askedIds(backend)).toHaveLength(1);
    expect(card.making()).toEqual({ block: BLOCK.block, progress: 0 });
    expect(line.moved).toHaveBeenCalledOnce();
    expect(line.settled).not.toHaveBeenCalled();
  });

  it('takes nothing while the line says the moment is not right, nor once the app is going away', async () => {
    const { backend, line, card } = await place();
    line.mayStart.mockReturnValue(false);

    card.takeNext(MATERIAL);

    expect(backend.requests).toEqual([]);
    expect(line.next).not.toHaveBeenCalled();

    line.mayStart.mockReturnValue(true);
    line.next.mockReturnValue(BLOCK);
    card.close();
    card.takeNext(MATERIAL);

    expect(backend.requests).toEqual([]);
  });

  it('asks again every two seconds for a unit refused because the card was taken, under a new id', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    const { backend, line, card } = await place(busy);
    line.next.mockReturnValueOnce(BLOCK);

    card.takeNext(MATERIAL);
    await flush();

    expect(line.wants).toHaveBeenCalledWith(BLOCK);
    expect(askedIds(backend)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS - 1);
    await flush();
    expect(askedIds(backend)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(askedIds(backend)).toHaveLength(2);
    expect(askedIds(backend)[1]).not.toBe(askedIds(backend)[0]);

    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3);
    await flush();

    expect(askedIds(backend)).toHaveLength(5);
    expect(new Set(askedIds(backend)).size).toBe(5); // a new id each time
    expect(BUSY_RETRY_MS).toBe(2000);
  });

  it('gives a refused unit back to the line once it no longer wants it, and takes the next', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    const { backend, line, card } = await place(busy);
    line.next.mockReturnValueOnce(BLOCK);
    line.wants.mockReturnValue(false);

    card.takeNext(MATERIAL);
    await flush();
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3);
    await flush();

    expect(askedIds(backend)).toHaveLength(1);
    expect(line.moved).toHaveBeenCalledTimes(2);
    expect(line.next).toHaveBeenCalledTimes(2);
    expect(card.making()).toBeNull();
  });

  it('hands the line a unit that ended, and holds nothing from then on', async () => {
    const { backend, line, card } = await place();
    line.next.mockReturnValue(BLOCK);

    card.takeNext(MATERIAL);
    await flush();
    backend.emit({ type: 'block.done', blockId: askedIds(backend)[0] ?? '', ok: true });
    await flush();

    expect(line.settled).toHaveBeenCalledOnce();
    expect(line.settled).toHaveBeenCalledWith(BLOCK, { ok: true, output: null });
    expect(card.making()).toBeNull();
    expect(line.next).toHaveBeenCalledOnce(); // the line says what follows an ending
  });

  it('fails the unit when the backend that had it goes away', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    const { backend, line, card } = await place();
    line.next.mockReturnValue(BLOCK);

    card.takeNext(MATERIAL);
    await flush();
    backend.die(1);
    await flush();

    expect(line.settled).toHaveBeenCalledOnce();
    expect(line.settled).toHaveBeenCalledWith(BLOCK, LOST);
    expect(card.making()).toBeNull();
  });

  it('tells the line the unit moved on with its progress, and hears nothing of a unit it did not ask for', async () => {
    const { backend, line, card } = await place();
    line.next.mockReturnValue(BLOCK);

    card.takeNext(MATERIAL);
    await flush();
    backend.emit({
      type: 'block.progress',
      blockId: '99999999-9999-4999-8999-999999999999',
      frame: 48,
      totalFrames: 48,
      fps: 1,
      etaSeconds: 1,
    });
    backend.emit({ type: 'block.done', blockId: '99999999-9999-4999-8999-999999999999', ok: true });
    await flush();

    expect(card.making()).toEqual({ block: BLOCK.block, progress: 0 });
    expect(line.moved).toHaveBeenCalledOnce();

    backend.emit({
      type: 'block.progress',
      blockId: askedIds(backend)[0] ?? '',
      frame: 24,
      totalFrames: 48,
      fps: 1,
      etaSeconds: 1,
    });

    expect(card.making()).toEqual({ block: BLOCK.block, progress: 0.5 });
    expect(line.moved).toHaveBeenCalledTimes(2);
    expect(line.settled).not.toHaveBeenCalled();
  });

  it('lets go of a unit only waiting for the card, and keeps one the backend has', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    const waiting = await place(busy);
    waiting.line.next.mockReturnValueOnce(BLOCK);

    waiting.card.takeNext(MATERIAL);
    await flush();

    waiting.card.letGo();
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3);
    await flush();

    expect(askedIds(waiting.backend)).toHaveLength(1);
    expect(waiting.card.making()).toBeNull();

    const onTheCard = await place();
    onTheCard.line.next.mockReturnValue(BLOCK);
    onTheCard.card.takeNext(MATERIAL);

    onTheCard.card.letGo();

    expect(onTheCard.card.making()).toEqual({ block: BLOCK.block, progress: 0 });
  });

  it('tells the backend to stop an export taken back, and hears nothing more of it', async () => {
    const { backend, line, card } = await place();
    const order = orderOf([]).order;
    line.next.mockReturnValue({ kind: 'export', order });

    card.takeNext(MATERIAL);
    await flush();
    expect(backend.commands()).toEqual(['export.run']);

    card.takeBack(order);
    backend.emit({ type: 'export.done', exportId: EXPORT, ok: true });
    await flush();

    expect(backend.commands()).toEqual(['export.run', 'export.cancel']);
    expect(backend.requests[1]?.payload).toEqual({ exportId: EXPORT });
    expect(line.settled).not.toHaveBeenCalled(); // the line ended it when it stopped it
    expect(card.making()).toBeNull();
  });

  it('asks nothing more once closed, though a unit was waiting for the card', async () => {
    vi.useFakeTimers(HOLD_THE_CLOCK);
    const { backend, line, card } = await place(busy);
    line.next.mockReturnValueOnce(BLOCK);

    card.takeNext(MATERIAL);
    await flush();
    card.close();
    await vi.advanceTimersByTimeAsync(BUSY_RETRY_MS * 3);
    await flush();

    expect(askedIds(backend)).toHaveLength(1);
    expect(card.making()).toBeNull();
  });
});
