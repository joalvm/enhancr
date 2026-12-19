import { promises as fs } from 'node:fs';
import type { JobState } from '@contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createJobsHarness,
  flush,
  type JobsHarness,
  jobSpecOf,
  statusHistory,
} from '../support/jobs-harness';

describe('JobStore and what the backend says about blocks', () => {
  let h: JobsHarness;

  afterEach(async () => {
    h.store.dispose();
    h.client.stop();
    vi.useRealTimers();
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true, maxRetries: 5 });
  });

  /** The job as it stands, copied: the store hands out the live object, which changes under it. */
  function standing(id: string): JobState {
    const state = h.store.get(id);

    if (state === undefined) {
      throw new Error(`There is no job ${id}`);
    }

    return { ...state };
  }

  it('leaves the running job alone, whatever is said about a block named like it', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();
    const before = standing(job.spec.id);

    // A block's events are told like a job's, under the block's own id; only their type tells
    // them apart — and that id may well be a job's, since both come from one generator.
    h.backends[0]?.emit({
      type: 'block.progress',
      blockId: job.spec.id,
      frame: 50,
      totalFrames: 100,
      fps: 12,
      etaSeconds: 1,
    });
    h.backends[0]?.emit({ type: 'block.done', blockId: job.spec.id, ok: true });
    h.backends[0]?.emit({
      type: 'block.done',
      blockId: job.spec.id,
      ok: false,
      error: { code: 'cancelled', message: 'Cancelled by the user' },
    });
    await flush();

    expect(standing(job.spec.id)).toEqual(before);
    expect(h.store.state().mode).toBe('running');
  });

  it('does not take a block’s failure for its job’s: the job ends only when the job says so', async () => {
    h = await createJobsHarness();
    const job = h.store.create(jobSpecOf('first', 1), true);
    await flush();

    h.backends[0]?.emit({
      type: 'block.done',
      blockId: job.spec.id,
      ok: false,
      error: { code: 'cancelled', message: 'Cancelled by the user' },
    });
    h.backends[0]?.emit({ type: 'job.done', jobId: job.spec.id, ok: true });
    await flush();

    expect(statusHistory(h, job.spec.id)).toEqual(['queued', 'running', 'completed']);
  });
});
