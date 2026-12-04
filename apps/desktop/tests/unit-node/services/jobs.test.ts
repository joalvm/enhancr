import { promises as fs } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createJobsHarness,
  flush,
  type JobsHarness,
  jobSpecOf,
  runToCompletion,
  statusHistory,
} from '../support/jobs-harness';
import { acknowledge } from '../support/scripted-backend';

describe('JobStore lifecycle', () => {
  let h: JobsHarness;

  afterEach(async () => {
    h.store.dispose();
    h.client.stop();
    vi.useRealTimers();
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true });
  });

  it('sends a job the moment the backend is there, and completes it by events', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(statusHistory(h, job.spec.id)).toEqual(['queued', 'running']);

    runToCompletion(h, job.spec.id);
    await flush();

    expect(statusHistory(h, job.spec.id)).toEqual(['queued', 'running', 'completed']);
    expect(h.store.get(job.spec.id)).toMatchObject({
      status: 'completed',
      progress: 1,
      currentFrame: 50,
    });
    expect(h.activity).toEqual([true, false]);
  });

  it('sends the next job only once the backend confirms the previous one is over', async () => {
    h = await createJobsHarness();
    const first = h.store.create(jobSpecOf('first', 1), true);
    h.store.create(jobSpecOf('second', 2), true);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(h.store.list().map((job) => job.status)).toEqual(['running', 'queued']);

    runToCompletion(h, first.spec.id);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.run']);
    expect(h.store.list().map((job) => job.status)).toEqual(['completed', 'running']);
  });

  it('fails a job the backend refuses, with the backend’s reason', async () => {
    h = await createJobsHarness();
    const backend = h.backends[0];
    const id = jobSpecOf('refused', 1).id;

    h.store.create(jobSpecOf('refused', 1), true);
    const request = backend?.requests[0];
    backend?.reply({
      id: request?.id ?? 0,
      ok: false,
      error: { code: 'not-found', message: 'Input video not found: C:/videos/gone.mp4' },
    });
    await flush();

    expect(statusHistory(h, id)).toEqual(['queued', 'running', 'failed']);
    expect(h.store.get(id)).toMatchObject({
      status: 'failed',
      error: 'Input video not found: C:/videos/gone.mp4',
      errorCode: 'not-found',
    });
  });

  it('tells the user a job is cancelled at once, and frees the GPU when the backend confirms', async () => {
    h = await createJobsHarness();
    const first = h.store.create(jobSpecOf('first', 1), true);
    h.store.create(jobSpecOf('second', 2), true);
    await flush();

    h.store.cancel(first.spec.id);
    await flush();

    expect(h.store.get(first.spec.id)?.status).toBe('cancelled');
    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.cancel']);
    expect(h.store.get(jobSpecOf('second', 2).id)?.status).toBe('queued');

    h.backends[0]?.emit({
      type: 'job.done',
      jobId: first.spec.id,
      ok: false,
      error: { code: 'cancelled', message: 'x' },
    });
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.cancel', 'job.run']);
    expect(h.store.get(first.spec.id)?.status).toBe('cancelled');
  });

  it('forwards what a job says to the log', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();

    h.backends[0]?.emit({
      type: 'job.log',
      jobId: job.spec.id,
      line: 'Script evaluation done in 0.8 seconds',
    });
    h.backends[0]?.emit({
      type: 'job.stage',
      jobId: job.spec.id,
      stage: 'render',
      label: 'Rendering',
    });
    await flush();

    expect(h.logs).toEqual(['Script evaluation done in 0.8 seconds']);
    expect(h.store.get(job.spec.id)?.stage).toBe('render');
  });

  it('ignores progress for a job that is not running', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();

    h.store.cancel(job.spec.id);
    h.backends[0]?.emit({
      type: 'job.progress',
      jobId: job.spec.id,
      frame: 10,
      totalFrames: 100,
      fps: 1,
      etaSeconds: 1,
    });
    await flush();

    expect(h.store.get(job.spec.id)).toMatchObject({ status: 'cancelled', progress: 0 });
  });

  it('gives a failed job another go', async () => {
    h = await createJobsHarness();
    const id = jobSpecOf('first', 1).id;
    h.store.create(jobSpecOf('first', 1), true);
    const request = h.backends[0]?.requests[0];
    h.backends[0]?.reply({
      id: request?.id ?? 0,
      ok: false,
      error: { code: 'pipeline-failed', message: 'VSPipe exited' },
    });
    await flush();

    h.store.retry(id);
    await flush();

    expect(statusHistory(h, id)).toEqual(['queued', 'running', 'failed', 'queued', 'running']);
    expect(h.store.get(id)).toMatchObject({ error: null, progress: 0 });
  });

  it('acknowledges an accepted job without ending it', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    const backend = h.backends[0];
    const request = backend?.requests[0];

    expect(backend).toBeDefined();
    expect(request).toBeDefined();

    if (backend === undefined || request === undefined) {
      return;
    }

    acknowledge(backend, request);
    await flush();

    expect(h.store.get(job.spec.id)?.status).toBe('running');
    expect(h.backends[0]?.commands()).toEqual(['job.run']);
  });
});
