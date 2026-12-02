import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { JobSpec, JobState } from '@contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobStore } from '../../../src/main/services/jobs';
import { PipelineClient } from '../../../src/main/services/pipeline';
import { acknowledge, ScriptedBackend } from '../support/scripted-backend';

const STEP_ID = '11111111-2222-4333-8444-555555555555';

/** Let every promise already in flight land (stream events, request promises, disk writes). */
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A job named `name`; the same name always gives the same valid id. */
function spec(name: string, createdAt: number): JobSpec {
  let hash = 0;
  for (const letter of name) {
    hash = Math.imul(hash, 31) + (letter.codePointAt(0) ?? 0);
  }

  return {
    id: `00000000-0000-4000-8000-${(hash >>> 0).toString(16).padStart(12, '0')}`,
    inputPath: `C:/videos/${name}.mp4`,
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    steps: [{ id: STEP_ID, kind: 'upscale', model: 'm', tiling: false, numStreams: 4 }],
    createdAt,
  };
}

type Harness = {
  dir: string;
  backends: ScriptedBackend[];
  client: PipelineClient;
  store: JobStore;
  updates: Map<string, JobState[]>;
  logs: string[];
  statuses: boolean[];
  activity: boolean[];
};

async function harness(saved?: string): Promise<Harness> {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'enhancr-queue-'));

  if (saved !== undefined) {
    await fs.writeFile(path.join(dir, 'queue.json'), saved, 'utf-8');
  }

  const backends: ScriptedBackend[] = [];
  const updates = new Map<string, JobState[]>();
  const logs: string[] = [];
  const statuses: boolean[] = [];
  const activity: boolean[] = [];
  const client = new PipelineClient(
    { pythonEnv: null, backendModule: 'pipeline', home: null },
    {},
    () => {
      const backend = new ScriptedBackend({ announce: true });
      backends.push(backend);

      return backend;
    },
  );
  const store = new JobStore({
    pipeline: client,
    dataDir: dir,
    onUpdate: (state) => updates.set(state.spec.id, [...(updates.get(state.spec.id) ?? []), state]),
    onRemoved: () => undefined,
    onLog: (_id, line) => logs.push(line),
    onPipelineStatus: (connected) => statuses.push(connected),
    onEngineProgress: () => undefined,
    onActivity: (running) => activity.push(running),
  });

  client.start();
  await store.load();
  await flush();

  return { dir, backends, client, store, updates, logs, statuses, activity };
}

type JobStatus = JobState['status'];

/** The statuses a job went through, each once — a progress tick repeats "running" without changing it. */
function history(h: Harness, id: string): JobStatus[] {
  const seen: JobStatus[] = [];
  const statusOf = (state: JobState): JobStatus => state.status;

  for (const state of h.updates.get(id) ?? []) {
    if (seen.at(-1) !== statusOf(state)) {
      seen.push(statusOf(state));
    }
  }

  return seen;
}

/** The scripted backend runs a job to a happy end: accepted, half way, done. */
function runToCompletion(h: Harness, id: string): void {
  h.backends[0]?.emit({
    type: 'job.progress',
    jobId: id,
    frame: 50,
    totalFrames: 100,
    fps: 12,
    etaSeconds: 4,
  });
  h.backends[0]?.emit({ type: 'job.done', jobId: id, ok: true });
}

describe('JobStore', () => {
  let h: Harness;

  afterEach(async () => {
    h.store.dispose();
    h.client.stop();
    vi.useRealTimers();
    // Stopping rejects the call in flight; its handler lands on the next tick.
    await flush();
    await h.store.saved();
    await fs.rm(h.dir, { recursive: true, force: true });
  });

  it('sends a job the moment the backend is there, and completes it by events', async () => {
    h = await harness();
    const job = h.store.create(spec('first', 1));
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(history(h, job.spec.id)).toEqual(['queued', 'running']);

    runToCompletion(h, job.spec.id);
    await flush();

    expect(history(h, job.spec.id)).toEqual(['queued', 'running', 'completed']);
    expect(h.store.get(job.spec.id)).toMatchObject({
      status: 'completed',
      progress: 1,
      currentFrame: 50,
    });
    expect(h.activity).toEqual([true, false]);
  });

  it('sends the next job only once the backend confirms the previous one is over', async () => {
    h = await harness();
    const first = h.store.create(spec('first', 1));
    h.store.create(spec('second', 2));
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run']);
    expect(h.store.list().map((job) => job.status)).toEqual(['running', 'queued']);

    runToCompletion(h, first.spec.id);
    await flush();

    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.run']);
    expect(h.store.list().map((job) => job.status)).toEqual(['completed', 'running']);
  });

  it('fails a job the backend refuses, with the backend’s reason', async () => {
    h = await harness();
    const backend = h.backends[0];
    const id = spec('refused', 1).id;

    h.store.create(spec('refused', 1));
    const request = backend?.requests[0];
    backend?.reply({
      id: request?.id ?? 0,
      ok: false,
      error: { code: 'not-found', message: 'Input video not found: C:/videos/gone.mp4' },
    });
    await flush();

    expect(history(h, id)).toEqual(['queued', 'running', 'failed']);
    expect(h.store.get(id)).toMatchObject({
      status: 'failed',
      error: 'Input video not found: C:/videos/gone.mp4',
    });
  });

  it('tells the user a job is cancelled at once, and frees the GPU when the backend confirms', async () => {
    h = await harness();
    const first = h.store.create(spec('first', 1));
    h.store.create(spec('second', 2));
    await flush();

    h.store.cancel(first.spec.id);
    await flush();

    expect(h.store.get(first.spec.id)?.status).toBe('cancelled');
    expect(h.backends[0]?.commands()).toEqual(['job.run', 'job.cancel']);
    expect(h.store.get(spec('second', 2).id)?.status).toBe('queued');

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

  it('fails the running job when the backend dies, and resumes the queue when it returns', async () => {
    h = await harness();
    const first = h.store.create(spec('first', 1));
    h.store.create(spec('second', 2));
    await flush();

    h.backends[0]?.die(1);
    await flush();

    expect(h.store.get(first.spec.id)).toMatchObject({
      status: 'failed',
      error: 'The backend disconnected while the job was running',
    });
    expect(h.store.get(spec('second', 2).id)?.status).toBe('queued');

    // Time is the subject: the backend is restarted after a one-second pause.
    await new Promise((resolve) => setTimeout(resolve, 1_200));

    expect(h.backends).toHaveLength(2);
    expect(h.backends[1]?.commands()).toEqual(['job.run']);
    expect(h.store.get(spec('second', 2).id)?.status).toBe('running');
  });

  it('carries the queue across a restart, and resumes what never finished', async () => {
    h = await harness();
    const done = h.store.create(spec('done', 1));
    runToCompletion(h, done.spec.id);
    const running = h.store.create(spec('running', 2));
    h.store.create(spec('waiting', 3));
    await flush();
    await h.store.saved();
    const saved = await fs.readFile(path.join(h.dir, 'queue.json'), 'utf-8');

    // The first life is over: its folder goes with it, so each run leaves nothing behind.
    h.store.dispose();
    h.client.stop();
    await flush();
    await fs.rm(h.dir, { recursive: true, force: true });
    h = await harness(saved);

    // The job that was running when the app died starts over; the one behind it waits.
    expect(h.store.list().map((job) => [job.spec.id, job.status])).toEqual([
      [done.spec.id, 'completed'],
      [running.spec.id, 'running'],
      [spec('waiting', 3).id, 'queued'],
    ]);
    expect(history(h, running.spec.id)).toEqual(['running']);
  });

  it('lets one unreadable entry go without taking the queue down', async () => {
    const good = {
      spec: spec('good', 1),
      status: 'completed',
      progress: 1,
      fps: null,
      etaSeconds: null,
      currentFrame: null,
      totalFrames: null,
      error: null,
      startedAt: 1,
      finishedAt: 2,
    };
    const legacy = { ...good, spec: spec('legacy', 2), status: 'failed' };
    const broken = { spec: { id: 'not-a-uuid' }, status: 'queued' };
    const notAJob = 42;
    h = await harness(JSON.stringify([good, legacy, broken, notAJob]));

    expect(h.store.list().map((job) => job.status)).toEqual(['completed', 'failed']);
  });

  it('forwards what a job says to the log', async () => {
    h = await harness();
    const job = h.store.create(spec('first', 1));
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
    h = await harness();
    const job = h.store.create(spec('first', 1));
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
    h = await harness();
    const id = spec('first', 1).id;
    h.store.create(spec('first', 1));
    const request = h.backends[0]?.requests[0];
    h.backends[0]?.reply({
      id: request?.id ?? 0,
      ok: false,
      error: { code: 'pipeline-failed', message: 'VSPipe exited' },
    });
    await flush();

    h.store.retry(id);
    await flush();

    expect(history(h, id)).toEqual(['queued', 'running', 'failed', 'queued', 'running']);
    expect(h.store.get(id)).toMatchObject({ error: null, progress: 0 });
  });

  it('saves the queue on a transition, not on every progress tick', async () => {
    h = await harness();
    const job = h.store.create(spec('first', 1));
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

  it('acknowledges an accepted job without ending it', async () => {
    h = await harness();
    const job = h.store.create(spec('first', 1));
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
