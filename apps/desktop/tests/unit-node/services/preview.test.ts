import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { BackendRequest, PreviewState } from '@contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { PreviewService } from '../../../src/main/services/preview';
import { createJobsHarness, flush, type JobsHarness, jobSpecOf } from '../support/jobs-harness';
import type { ScriptedBackend } from '../support/scripted-backend';

const RANGE = { start: 0, end: 48 };

type PreviewHarness = JobsHarness & {
  previews: PreviewService;
  /** Every state the service pushed, in order. */
  states: (PreviewState | null)[];
};

type Answer = (request: BackendRequest, backend: ScriptedBackend) => void;

async function createPreviewHarness(answer?: Answer): Promise<PreviewHarness> {
  const h = await createJobsHarness(undefined, {
    announce: true,
    onRequest: answer ?? (() => undefined),
  });
  const states: (PreviewState | null)[] = [];
  const previews = new PreviewService({
    pipeline: h.client,
    jobs: h.store,
    dir: path.join(h.dir, 'previews'),
    onState: (state) => states.push(state),
  });
  await previews.prepare();

  return { ...h, previews, states };
}

describe('PreviewService failures', () => {
  let h: PreviewHarness | undefined;

  afterEach(async () => {
    if (h !== undefined) {
      h.previews.cancel();
      h.store.dispose();
      h.client.stop();
      await flush();
      await h.store.saved();
      await fs.rm(h.dir, { recursive: true, force: true });
      h = undefined;
    }
  });

  it('ends a preview failed with the code its job died with', async () => {
    h = await createPreviewHarness();
    const started = h.previews.start(jobSpecOf('clip', 1), RANGE);
    await flush();

    h.backends[0]?.emit({
      type: 'job.done',
      jobId: started.id,
      ok: false,
      error: {
        code: 'gpu-memory',
        message: 'the GPU ran out of memory — VSPipe exited with code 1',
      },
    });

    expect(h.states.at(-1)).toMatchObject({
      status: 'failed',
      errorCode: 'gpu-memory',
      error: 'the GPU ran out of memory — VSPipe exited with code 1',
    });
  });

  it('ends a preview the backend refused with the code of the refusal', async () => {
    h = await createPreviewHarness((request, backend) => {
      if (request.cmd === 'job.run') {
        backend.reply({
          id: request.id,
          ok: false,
          error: { code: 'busy', message: 'A job is already running' },
        });
      }
    });

    h.previews.start(jobSpecOf('clip', 1), RANGE);
    await flush();
    await flush();

    expect(h.states.at(-1)).toMatchObject({ status: 'failed', errorCode: 'busy' });
  });

  it('carries no code while it waits, runs and when it is ready', async () => {
    h = await createPreviewHarness();
    const started = h.previews.start(jobSpecOf('clip', 1), RANGE);
    await flush();
    expect(h.states.at(-1)).toMatchObject({ status: 'running', errorCode: null });

    h.backends[0]?.emit({
      type: 'job.progress',
      jobId: started.id,
      frame: 24,
      totalFrames: 48,
      fps: 12,
      etaSeconds: 2,
    });
    h.backends[0]?.emit({ type: 'job.done', jobId: started.id, ok: true });

    expect(h.states.at(-1)).toMatchObject({ status: 'ready', errorCode: null, error: null });
  });
});
