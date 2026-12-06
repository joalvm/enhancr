import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { BackendEvent, FrameRange, JobErrorCode, JobSpec, PreviewState } from '@contracts';
import type { JobStore } from './jobs';
import type { PipelineClient } from './pipeline';
import { PipelineError } from './pipeline-error';

type PreviewOptions = {
  pipeline: PipelineClient;
  jobs: JobStore;
  /** Where rendered previews are written; emptied as previews are replaced. */
  dir: string;
  onState: (state: PreviewState | null) => void;
};

type Request = { spec: Omit<JobSpec, 'preview'>; range: FrameRange };

/** How a preview's attempt on the GPU ended. */
type Outcome = { ok: true } | { ok: false; error: string | null; errorCode: JobErrorCode };

/**
 * Where one app's rendered previews live. Under its data folder, never in the temp dir everyone
 * shares: the single-instance lock lives in the data folder, so a second app open at once — another
 * data folder — clears its own and nothing of the first.
 */
export function previewsPath(userData: string): string {
  return path.join(userData, 'previews');
}

/**
 * One preview at a time: a short stretch of the video through the chain,
 * rendered ahead of the queue. It waits for the job on the GPU to finish, and
 * keeps the queue from starting the next one until it is done.
 */
export class PreviewService {
  private readonly options: PreviewOptions;
  private current: PreviewState | null = null;
  private request: Request | null = null;
  private release: (() => void) | null = null;

  constructor(options: PreviewOptions) {
    this.options = options;
    options.pipeline.on('event', (event) => this.onEvent(event));
  }

  /** Clears what an earlier run of this app left behind. */
  async prepare(): Promise<void> {
    await fs.rm(this.options.dir, { recursive: true, force: true });
    await fs.mkdir(this.options.dir, { recursive: true });
  }

  start(spec: Omit<JobSpec, 'preview'>, range: FrameRange): PreviewState {
    this.cancel();

    const state: PreviewState = {
      id: crypto.randomUUID(),
      status: 'waiting',
      range,
      progress: 0,
      file: null,
      error: null,
      errorCode: null,
    };

    this.request = { spec, range };
    this.release = this.options.jobs.hold();
    this.set(state);
    this.tryRun();

    return state;
  }

  cancel(): void {
    const current = this.current;

    if (current === null) {
      return;
    }

    if (current.status === 'running') {
      void this.options.pipeline.call('job.cancel', { jobId: current.id }).catch(() => undefined);
    }

    if (current.file !== null) {
      void fs.rm(current.file, { force: true });
    }

    this.request = null;
    this.free();
    this.set(null);
  }

  private tryRun(): void {
    const current = this.current;
    const request = this.request;

    if (current?.status !== 'waiting' || request === null || this.options.jobs.busy) {
      return;
    }

    const spec: JobSpec = {
      ...request.spec,
      id: current.id,
      preview: request.range,
      output: {
        ...request.spec.output,
        directory: this.options.dir,
        container: 'mp4',
        videoCodec: 'h264',
      },
    };

    this.set({ ...current, status: 'running' });
    void this.options.pipeline.call('job.run', { spec }).catch((error: unknown) =>
      this.finish(current.id, {
        ok: false,
        error: String(error),
        errorCode: error instanceof PipelineError ? error.code : 'unknown',
      }),
    );
  }

  private onEvent(event: BackendEvent): void {
    const id = this.current?.id;

    if (event.type === 'job.done' && event.jobId !== id) {
      // The queue's job left the GPU: a waiting preview goes next.
      this.tryRun();
      return;
    }

    if (event.type === 'job.progress' && event.jobId === id && this.current !== null) {
      const progress = event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0;
      this.set({ ...this.current, progress });
    } else if (event.type === 'job.done' && event.jobId === id) {
      this.finish(id, outcomeOf(event));
    }
  }

  private finish(id: string, outcome: Outcome): void {
    const current = this.current;

    if (current?.id !== id) {
      return;
    }

    this.free();
    this.set(
      outcome.ok
        ? {
            ...current,
            status: 'ready',
            progress: 1,
            file: path.join(this.options.dir, `${id}.mp4`),
          }
        : {
            ...current,
            status: 'failed',
            error: outcome.error ?? 'The preview failed',
            errorCode: outcome.errorCode,
          },
    );
  }

  private free(): void {
    this.release?.();
    this.release = null;
  }

  private set(state: PreviewState | null): void {
    this.current = state;
    this.options.onState(state);
  }
}

/** What the backend's word on the attempt means for the preview; a failure keeps its code. */
function outcomeOf(event: Extract<BackendEvent, { type: 'job.done' }>): Outcome {
  if (event.ok) {
    return { ok: true };
  }

  return {
    ok: false,
    error: event.error?.message ?? null,
    errorCode: event.error?.code ?? 'unknown',
  };
}
