import type { IpcCommand, JobSpec, JobState } from '@contracts';
import { describe, expect, it } from 'vitest';
import { selectShown } from '../../../src/renderer/features/queue/queue-selectors';
import { createQueueStore } from '../../../src/renderer/features/queue/queue-store';

const STEP_ID = '11111111-2222-4333-8444-555555555555';

/** A job whose number is in its id and in when it was created. */
function spec(number: number): JobSpec {
  return {
    id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
    inputPath: `C:/videos/${String(number)}.mp4`,
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    steps: [{ id: STEP_ID, kind: 'upscale', model: 'm', tiling: false, numStreams: 4 }],
    createdAt: number,
  };
}

function state(number: number, change: Partial<JobState> = {}): JobState {
  return {
    spec: spec(number),
    status: 'queued',
    stage: null,
    progress: 0,
    fps: null,
    etaSeconds: null,
    currentFrame: null,
    totalFrames: null,
    error: null,
    errorCode: null,
    startedAt: null,
    finishedAt: null,
    outputPath: null,
    outputBytes: null,
    ...change,
  };
}

/** A list the main process has been asked for and not answered yet. */
function asked(): { promise: Promise<JobState[]>; answer: (jobs: JobState[]) => void } {
  const hands: { answer: (jobs: JobState[]) => void } = { answer: () => undefined };
  const promise = new Promise<JobState[]>((resolve) => {
    hands.answer = resolve;
  });

  return { promise, answer: (jobs) => hands.answer(jobs) };
}

function queueOf(list: () => Promise<JobState[]>, sent: IpcCommand[] = []) {
  return createQueueStore({
    list,
    send: async (command) => {
      sent.push(command);
    },
  });
}

const numbers = (jobs: readonly JobState[]): number[] => jobs.map((job) => job.spec.createdAt);

describe('the queue when the backend comes back', () => {
  it('shows the list the main process keeps, in the order it keeps it', async () => {
    const queue = queueOf(async () => [state(2), state(1)]);

    await queue.getState().load();

    expect(numbers(queue.getState().jobs)).toEqual([2, 1]);
  });

  it('lets a change that arrives while the list is on its way win over the list', async () => {
    const list = asked();
    const queue = queueOf(() => list.promise);
    const loading = queue.getState().load();
    const running = state(1, { status: 'running', progress: 0.5 });

    queue.getState().upsert(running);
    list.answer([state(1)]);
    await loading;

    expect(queue.getState().jobs).toEqual([running]);
  });

  it('keeps away a job taken away while the list was on its way', async () => {
    const list = asked();
    const queue = queueOf(() => list.promise);
    const loading = queue.getState().load();

    queue.getState().remove(spec(1).id);
    list.answer([state(1), state(2)]);
    await loading;

    expect(numbers(queue.getState().jobs)).toEqual([2]);
  });

  it('keeps a job that arrived after the list was taken', async () => {
    const list = asked();
    const queue = queueOf(() => list.promise);
    const loading = queue.getState().load();

    queue.getState().upsert(state(3));
    list.answer([state(1)]);
    await loading;

    expect(numbers(queue.getState().jobs)).toEqual([1, 3]);
  });

  it('takes a later list as it is: what changed before it was asked for is already in it', async () => {
    const list = asked();
    const queue = queueOf(() => list.promise);
    const loading = queue.getState().load();

    queue.getState().upsert(state(1, { status: 'running' }));
    list.answer([state(1)]);
    await loading;

    await queue.getState().load();

    expect(queue.getState().jobs).toEqual([state(1)]);
  });
});

describe('changing the order of the queue', () => {
  it('shows the new order at once and tells the main process', async () => {
    const sent: IpcCommand[] = [];
    const queue = queueOf(async () => [state(1), state(2), state(3)], sent);

    await queue.getState().load();
    queue.getState().reorder([spec(3).id, spec(1).id, spec(2).id]);

    expect(numbers(queue.getState().jobs)).toEqual([3, 1, 2]);
    expect(sent).toEqual([{ type: 'jobs:reorder', ids: [spec(3).id, spec(1).id, spec(2).id] }]);
  });

  it('takes the order the main process settles on', async () => {
    const queue = queueOf(async () => [state(1), state(2)]);

    await queue.getState().load();
    queue.getState().applyOrder([spec(2).id, spec(1).id]);

    expect(numbers(queue.getState().jobs)).toEqual([2, 1]);
  });
});

describe('the job the details show', () => {
  it('is the one chosen, while it is in the list', async () => {
    const queue = queueOf(async () => [state(1, { status: 'running' }), state(2)]);

    await queue.getState().load();
    queue.getState().select(spec(2).id);

    expect(selectShown(queue.getState())).toBe(spec(2).id);
  });

  it('is the running one when none is chosen, and stays on it once it finishes', async () => {
    const queue = queueOf(async () => [
      state(1, { status: 'completed', startedAt: 1 }),
      state(2, { status: 'running', startedAt: 2 }),
    ]);

    await queue.getState().load();

    expect(selectShown(queue.getState())).toBe(spec(2).id);

    queue.getState().upsert(state(2, { status: 'completed', startedAt: 2 }));

    expect(selectShown(queue.getState())).toBe(spec(2).id);
  });

  it('is the first when nothing has run yet', async () => {
    const queue = queueOf(async () => [state(1), state(2)]);

    await queue.getState().load();

    expect(selectShown(queue.getState())).toBe(spec(1).id);
  });

  it('is none when the queue is empty', () => {
    expect(selectShown(queueOf(async () => []).getState())).toBeNull();
  });
});
