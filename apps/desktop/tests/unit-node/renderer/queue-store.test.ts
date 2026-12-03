import type { JobSpec, JobState } from '@contracts';
import { describe, expect, it } from 'vitest';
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

function queueOf(list: () => Promise<JobState[]>) {
  return createQueueStore({
    list,
    cancel: async () => undefined,
    retry: async () => undefined,
    dismiss: async () => undefined,
    reveal: async () => undefined,
  });
}

const numbers = (jobs: readonly JobState[]): number[] => jobs.map((job) => job.spec.createdAt);

describe('the queue when the backend comes back', () => {
  it('shows the list the main process keeps, in the order the jobs arrived', async () => {
    const queue = queueOf(async () => [state(2), state(1)]);

    await queue.getState().load();

    expect(numbers(queue.getState().jobs)).toEqual([1, 2]);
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
