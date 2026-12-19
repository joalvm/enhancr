import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueuedJobState, readQueueFile } from '../../../src/main/services/job-queue-disk';
import {
  createJobsHarness,
  flush,
  type JobsHarness,
  jobSpecOf,
  runToCompletion,
  statusHistory,
} from '../support/jobs-harness';

describe('JobStore persistence and recovery', () => {
  let h: JobsHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      h.store.dispose();
      h.client.stop();
      vi.useRealTimers();
      await flush();
      await h.store.saved();
      await fs.rm(h.dir, { recursive: true, force: true });
      h = undefined;
    }
  });

  it('fails the running job when the backend dies, and resumes the queue when it returns', async () => {
    h = await createJobsHarness();
    const first = h.store.create(jobSpecOf('first', 1), true);
    h.store.create(jobSpecOf('second', 2), true);
    await flush();

    h.backends[0]?.die(1);
    await flush();

    expect(h.store.get(first.spec.id)).toMatchObject({
      status: 'failed',
      error: 'The backend disconnected while the job was running',
    });
    expect(h.store.get(jobSpecOf('second', 2).id)?.status).toBe('queued');

    // timing-policy: the backend reconnect backoff is 1s and time is the subject
    await new Promise((resolve) => setTimeout(resolve, 1_200));

    expect(h.backends).toHaveLength(2);
    expect(h.backends[1]?.commands()).toEqual(['job.run']);
    expect(h.store.get(jobSpecOf('second', 2).id)?.status).toBe('running');
  });

  it('carries the queue across a restart, and resumes what never finished', async () => {
    h = await createJobsHarness();
    const done = h.store.create(jobSpecOf('done', 1), true);
    runToCompletion(h, done.spec.id);
    const running = h.store.create(jobSpecOf('running', 2), true);
    h.store.create(jobSpecOf('waiting', 3), true);
    await flush();
    await h.store.saved();
    const saved = await fs.readFile(path.join(h.dir, 'queue.json'), 'utf-8');

    h.store.dispose();
    h.client.stop();
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true, maxRetries: 5 });
    h = await createJobsHarness(saved);

    expect(h.store.list().map((job) => [job.spec.id, job.status])).toEqual([
      [done.spec.id, 'completed'],
      [running.spec.id, 'running'],
      [jobSpecOf('waiting', 3).id, 'queued'],
    ]);
    expect(statusHistory(h, running.spec.id)).toEqual(['running']);
  });

  it('puts a job found running back in line, without the progress of the attempt that was cut off', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'enhancr-queue-'));
    const file = path.join(dir, 'queue.json');
    const cutOff = {
      ...createQueuedJobState(jobSpecOf('cut-off', 1)),
      status: 'running',
      stage: 'render',
      progress: 0.28,
      fps: 10.2,
      etaSeconds: 94,
      currentFrame: 403,
      totalFrames: 1440,
      startedAt: 1_700_000_000_000,
    };

    try {
      await fs.writeFile(file, JSON.stringify([cutOff]));

      expect(await readQueueFile(file)).toEqual([
        {
          spec: cutOff.spec,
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
        },
      ]);
    } finally {
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });

  it('drops a saved job carrying a step kind the contract no longer knows, and keeps the rest', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'enhancr-queue-'));
    const file = path.join(dir, 'queue.json');
    // Written by hand: no factory builds this step any more, only an old queue file carries it.
    const legacy = {
      ...createQueuedJobState(jobSpecOf('legacy', 1)),
      spec: {
        ...jobSpecOf('legacy', 1),
        steps: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            kind: 'restore',
            model: 'drunet',
            numStreams: 4,
            deband: { enabled: false },
            temporal: { enabled: false },
            denoiseML: { enabled: true, sigma: 15 },
            spatial: { enabled: false },
            sharpen: { enabled: false },
            grain: { enabled: false },
          },
        ],
      },
    };
    const completed = {
      ...createQueuedJobState(jobSpecOf('done', 2)),
      status: 'completed',
      progress: 1,
      startedAt: 1,
      finishedAt: 2,
    };
    const running = { ...createQueuedJobState(jobSpecOf('cut-off', 3)), status: 'running' };

    try {
      await fs.writeFile(file, JSON.stringify([legacy, completed, running]));

      const jobs = await readQueueFile(file);

      expect(jobs.map((job) => job.spec.id)).toEqual([completed.spec.id, running.spec.id]);
      expect(jobs[1]).toMatchObject({ status: 'queued', progress: 0 });
    } finally {
      await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });

  it('waits for the backend to announce itself before resuming a saved queue', async () => {
    const waiting = createQueuedJobState(jobSpecOf('waiting', 1));
    h = await createJobsHarness(JSON.stringify([waiting]), { announce: false });

    expect(h.store.get(waiting.spec.id)).toMatchObject({ status: 'queued', error: null });
    expect(h.store.state().mode).toBe('running');
    expect(h.backends[0]?.commands()).toEqual([]);

    h.backends[0]?.announce();
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(h.store.get(waiting.spec.id)?.status).toBe('running');
  });

  it('lets one unreadable entry go without taking the queue down', async () => {
    const good = {
      ...createQueuedJobState(jobSpecOf('good', 1)),
      status: 'completed',
      progress: 1,
      startedAt: 1,
      finishedAt: 2,
    };
    const legacy = { ...good, spec: jobSpecOf('legacy', 2), status: 'failed' };
    const broken = { spec: { id: 'not-a-uuid' }, status: 'queued' };
    const notAJob = 42;
    h = await createJobsHarness(JSON.stringify([good, legacy, broken, notAJob]));

    expect(h.store.list().map((job) => job.status)).toEqual(['completed', 'failed']);
  });

  it('returns empty list when queue file does not exist', async () => {
    expect(await readQueueFile(path.join(process.cwd(), 'nonexistent-queue-12345.json'))).toEqual(
      [],
    );
  });

  it('saves the queue on a transition, not on every progress tick', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();
    await h.store.saved();
    const before = await fs.readFile(path.join(h.dir, 'queue.json'), 'utf-8');

    h.backends[0]?.emit({
      type: 'job.progress',
      jobId: job.spec.id,
      frame: 10,
      totalFrames: 100,
      fps: 1,
      etaSeconds: 1,
    });
    await flush();
    await h.store.saved();
    const after = await fs.readFile(path.join(h.dir, 'queue.json'), 'utf-8');

    expect(after).toBe(before);
    expect(JSON.parse(after)).toMatchObject([{ status: 'running' }]);

    runToCompletion(h, job.spec.id);
    await flush();
    await h.store.saved();

    expect(JSON.parse(await fs.readFile(path.join(h.dir, 'queue.json'), 'utf-8'))).toMatchObject([
      { status: 'completed' },
    ]);
  });
});
