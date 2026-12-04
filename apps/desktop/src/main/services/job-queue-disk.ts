import fs, { promises as fsp } from 'node:fs';
import path from 'node:path';
import { type JobSpec, type JobState, jobStateSchema } from '@contracts';

/** Creates a fresh queued JobState for a newly submitted JobSpec. */
export function createQueuedJobState(spec: JobSpec): JobState {
  return {
    spec,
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
  };
}

/** Patch that resets a failed or cancelled job back to queued. */
export const RETRY_JOB_PATCH: Partial<JobState> = {
  status: 'queued',
  progress: 0,
  fps: null,
  etaSeconds: null,
  currentFrame: null,
  totalFrames: null,
  error: null,
  errorCode: null,
  startedAt: null,
  finishedAt: null,
  stage: null,
  outputPath: null,
  outputBytes: null,
};

/** Reads persisted jobs from disk, skipping corrupt entries and requeuing interrupted runs. */
export async function readQueueFile(file: string): Promise<JobState[]> {
  let raw: unknown;

  try {
    raw = JSON.parse(await fsp.readFile(file, 'utf-8')) as unknown;
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';

    if (!missing) {
      console.error('[jobs] the queue file is unreadable, starting empty:', error);
    }

    return [];
  }

  if (!Array.isArray(raw)) {
    console.error('[jobs] the queue file is not a list, starting empty');
    return [];
  }

  const jobs: JobState[] = [];

  for (const entry of raw) {
    const parsed = jobStateSchema.safeParse(entry);

    if (!parsed.success) {
      console.error('[jobs] dropping an unreadable job:', parsed.error.message);
      continue;
    }

    const state = parsed.data;
    jobs.push({
      ...state,
      status: state.status === 'running' ? 'queued' : state.status,
      stage: null,
    });
  }

  return jobs;
}

/** Atomically writes a serialized queue snapshot unless the store was already disposed. */
export async function writeQueueFile(
  file: string,
  snapshot: string,
  isDisposed: () => boolean,
): Promise<void> {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(`${file}.tmp`, snapshot, 'utf-8');

  if (isDisposed()) {
    await fsp.rm(`${file}.tmp`, { force: true });
    return;
  }

  await fsp.rename(`${file}.tmp`, file);
}

/** Synchronous atomic flush used during process shutdown. */
export function flushQueueFileSync(file: string, jobs: readonly JobState[]): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(jobs), 'utf-8');
    fs.renameSync(`${file}.tmp`, file);
  } catch (error) {
    console.error('[jobs] could not save the queue on the way out:', error);
  }
}
