import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BackendRequest, JobSpec, JobState } from '@contracts';
import { JobStore } from '../../../src/main/services/jobs';
import { PipelineClient } from '../../../src/main/services/pipeline';
import { ScriptedBackend } from './scripted-backend';

const STEP_ID = '11111111-2222-4333-8444-555555555555';

/** Let every promise already in flight land (stream events, request promises, disk writes). */
export const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A job named `name`; the same name always gives the same valid id. */
export function jobSpecOf(name: string, createdAt: number): JobSpec {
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

export type JobsHarness = {
  dir: string;
  backends: ScriptedBackend[];
  client: PipelineClient;
  store: JobStore;
  updates: Map<string, JobState[]>;
  logs: string[];
  statuses: boolean[];
  activity: boolean[];
};

export type JobsHarnessOptions = {
  /** Each backend announces the protocol as soon as it exists; off, the test calls `announce()`. */
  announce: boolean;
  /** Sees every request the way the backend would, and may answer it in place of the backend. */
  onRequest?: (request: BackendRequest, backend: ScriptedBackend) => void;
};

export async function createJobsHarness(
  saved?: string,
  options: JobsHarnessOptions = { announce: true },
): Promise<JobsHarness> {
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
      const backend = new ScriptedBackend({
        announce: options.announce,
        onRequest: (request, scripted) => options.onRequest?.(request, scripted),
      });
      backends.push(backend);

      return backend;
    },
  );
  const store = new JobStore({
    pipeline: client,
    dataDir: dir,
    onUpdate: (state) => updates.set(state.spec.id, [...(updates.get(state.spec.id) ?? []), state]),
    onOrdered: () => undefined,
    onQueueState: () => undefined,
    onDrained: () => undefined,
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

/** The statuses a job went through, each once. */
export function statusHistory(h: JobsHarness, id: string): JobState['status'][] {
  const seen: JobState['status'][] = [];

  for (const state of h.updates.get(id) ?? []) {
    if (seen.at(-1) !== state.status) {
      seen.push(state.status);
    }
  }

  return seen;
}

/** Runs a job to completion through scripted backend events. */
export function runToCompletion(h: JobsHarness, id: string): void {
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
