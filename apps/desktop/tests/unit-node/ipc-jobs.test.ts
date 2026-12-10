import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ipcCommandSchema } from '@contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IpcDeps } from '../../src/main/ipc-deps';
import { runJobCommand } from '../../src/main/ipc-jobs';
import { ExportService } from '../../src/main/services/export';
import { PreviewService } from '../../src/main/services/preview';
import { ProcessingScheduler } from '../../src/main/services/processing';
import { ProjectStore } from '../../src/main/services/projects';
import { SettingsStore } from '../../src/main/services/settings';
import { createJobsHarness, flush, type JobsHarness, jobSpecOf } from './support/jobs-harness';

/** The real services around the queue, as the app wires them, on temporary folders. */
function depsFor(h: JobsHarness): IpcDeps {
  const projectsFolder = () => path.join(h.dir, 'projects');
  const processing = new ProcessingScheduler({
    pipeline: h.client,
    projectsFolder,
    onState: () => undefined,
  });

  return {
    settings: new SettingsStore(h.dir),
    jobs: h.store,
    previews: new PreviewService({
      pipeline: h.client,
      jobs: h.store,
      dir: path.join(h.dir, 'previews'),
      onState: () => undefined,
    }),
    projects: new ProjectStore({ folder: projectsFolder, now: Date.now }),
    processing,
    exports: new ExportService({
      pipeline: h.client,
      processing,
      projectsFolder,
      outputFolder: () => path.join(h.dir, 'outputs'),
      onState: () => undefined,
      busy: () => h.store.busy,
      afterWork: () => undefined,
    }),
    pipeline: h.client,
    runtime: { home: null, pythonEnv: null },
    openPath: async () => '',
    documents: h.dir,
  };
}

describe('jobs:retry over the bridge', () => {
  let h: JobsHarness;
  let deps: IpcDeps;

  afterEach(async () => {
    h.store.dispose();
    h.client.stop();
    vi.useRealTimers();
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true });
  });

  /** Starts a job and has the backend fail it: the card ran out of memory. */
  async function aJobTheCardCouldNotHold(): Promise<string> {
    h = await createJobsHarness();
    deps = depsFor(h);
    const spec = jobSpecOf('first', 1);
    h.store.create(spec, true);
    h.backends[0]?.reply({
      id: h.backends[0]?.requests[0]?.id ?? 0,
      ok: false,
      error: { code: 'gpu-memory', message: 'the GPU ran out of memory' },
    });
    await flush();

    return spec.id;
  }

  it('retries with every upscale in tiles when the command asks for it', async () => {
    const id = await aJobTheCardCouldNotHold();

    await runJobCommand(ipcCommandSchema.parse({ type: 'jobs:retry', id, tiled: true }), deps);
    await flush();

    expect(h.backends[0]?.requests[1]?.payload.spec).toMatchObject({
      steps: [{ tiling: true }],
    });
  });

  it('retries with the same recipe when the command says nothing about tiles', async () => {
    const id = await aJobTheCardCouldNotHold();

    await runJobCommand(ipcCommandSchema.parse({ type: 'jobs:retry', id }), deps);
    await flush();

    expect(h.backends[0]?.requests[1]?.payload.spec).toMatchObject({
      steps: [{ tiling: false }],
    });
  });

  it('refuses to retry a job that is still going', async () => {
    h = await createJobsHarness();
    deps = depsFor(h);
    const id = h.store.create(jobSpecOf('first', 1), true).spec.id;
    await flush();

    await expect(
      runJobCommand(ipcCommandSchema.parse({ type: 'jobs:retry', id, tiled: true }), deps),
    ).rejects.toThrow('Only a failed or cancelled job can be retried');

    expect(h.store.get(id)?.status).toBe('running');
    expect(h.backends[0]?.commands()).toEqual(['job.run']);
  });
});
