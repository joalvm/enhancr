import { promises as fs } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createJobsHarness,
  flush,
  type JobsHarness,
  jobSpecOf,
  runToCompletion,
} from '../support/jobs-harness';

describe('the queue starting, pausing and resuming', () => {
  let h: JobsHarness;

  afterEach(async () => {
    h.store.dispose();
    h.client.stop();
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true });
  });

  it('keeps a job added to an idle queue waiting until the queue is started', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('later', 1), false);
    await flush();

    expect(h.backends[0]?.commands()).toEqual([]);
    expect(h.store.state().mode).toBe('idle');

    h.store.setPaused(false);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(h.store.get(job.spec.id)?.status).toBe('running');
  });

  it('holds the running job when paused, starts nothing new, and picks up on resume', async () => {
    h = await createJobsHarness();
    const first = h.store.create(jobSpecOf('first', 1), true);
    h.store.create(jobSpecOf('second', 2), false);
    await flush();

    h.store.setPaused(true);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.pause']);
    expect(h.store.state().mode).toBe('paused');

    h.store.setPaused(false);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.pause', 'job.resume']);

    runToCompletion(h, first.spec.id);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.pause', 'job.resume', 'job.run']);
  });
});
