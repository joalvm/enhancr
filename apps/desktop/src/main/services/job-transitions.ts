import {
  type BackendEvent,
  type JobErrorCode,
  type JobSpec,
  type JobState,
  jobStateSchema,
  type QueueState,
  type WhenDone,
} from '@contracts';

type EnginePhase = Extract<BackendEvent, { type: 'engine.progress' }>['phase'];
export type JobLifecycleEvent = Extract<
  BackendEvent,
  { type: 'job.stage' | 'job.progress' | 'job.done' }
>;

/** Whether the backend's event speaks of a job of the queue; a block or an engine is not its business. */
export function isJobLifecycle(event: BackendEvent): event is JobLifecycleEvent {
  return event.type === 'job.stage' || event.type === 'job.progress' || event.type === 'job.done';
}

export type JobStoreEvents = {
  onUpdate: (state: JobState) => void;
  /** The jobs were put in another order; every id, in the new one. */
  onOrdered: (ids: string[]) => void;
  /** The queue started, paused or ran out of work. */
  onQueueState: (state: QueueState) => void;
  /** The queue ran out of work after doing some: time for what the user asked to happen then. */
  onDrained: (whenDone: WhenDone) => void;
  onRemoved: (id: string) => void;
  onLog: (id: string, line: string) => void;
  onPipelineStatus: (connected: boolean) => void;
  onEngineProgress: (buildId: string, phase: EnginePhase) => void;
  onActivity: (running: boolean) => void;
};

export const BACKEND_LOST_ERROR = 'The backend disconnected while the job was running';

export function isOpenJob(status: JobState['status']): boolean {
  return status === 'queued' || status === 'running';
}

export function isRetryableJob(status: JobState['status']): boolean {
  return status === 'failed' || status === 'cancelled';
}

export function cancelledPatch(): Partial<JobState> {
  return { status: 'cancelled', stage: null, error: null, errorCode: null, finishedAt: Date.now() };
}

export function failedPatch(error: string, errorCode: JobErrorCode = 'unknown'): Partial<JobState> {
  return { status: 'failed', stage: null, error, errorCode, finishedAt: Date.now() };
}

const BACK_IN_LINE: Partial<JobState> = {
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

/**
 * A job found running by an app that was not the one running it: back in line as if it had never
 * started. What the cut-off attempt measured is not what the next one will.
 */
export function interruptedPatch(): Partial<JobState> {
  return { ...BACK_IN_LINE };
}

/** What a retry asks for: the job back in line, and with `tiled` every upscale in tiles. */
export function retryPatch(spec: JobSpec, tiled: boolean): Partial<JobState> {
  return { ...interruptedPatch(), spec: tiled ? tiledSpec(spec) : spec };
}

/** The same recipe with every upscale in tiles: what fits a card that ran out of memory. */
function tiledSpec(spec: JobSpec): JobSpec {
  return {
    ...spec,
    steps: spec.steps.map((step) => (step.kind === 'upscale' ? { ...step, tiling: true } : step)),
  };
}

/** Validates and applies a partial patch onto an existing JobState, or returns null if invalid. */
export function applyJobPatch(current: JobState, partial: Partial<JobState>): JobState | null {
  const next = jobStateSchema.safeParse({ ...current, ...partial });

  if (!next.success) {
    console.error('[jobs] an update did not describe a job, dropped:', next.error.message);
    return null;
  }

  return next.data;
}

/** Patch applied when a job reports a progress tick while running. */
export function progressPatch(
  event: Extract<BackendEvent, { type: 'job.progress' }>,
): Partial<JobState> {
  return {
    progress: event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0,
    currentFrame: event.frame,
    totalFrames: event.totalFrames,
    fps: event.fps,
    etaSeconds: event.etaSeconds,
  };
}

/** Patch applied when the backend confirms a running job has finished. */
export function donePatch(event: Extract<BackendEvent, { type: 'job.done' }>): Partial<JobState> {
  const finishedAt = Date.now();

  if (event.ok) {
    return {
      status: 'completed',
      progress: 1,
      stage: null,
      error: null,
      errorCode: null,
      finishedAt,
      outputPath: event.output?.path ?? null,
      outputBytes: event.output?.bytes ?? null,
    };
  }

  if (event.error?.code === 'cancelled') {
    return { status: 'cancelled', stage: null, error: null, errorCode: null, finishedAt };
  }

  return {
    status: 'failed',
    stage: null,
    error: event.error?.message ?? 'The job failed',
    errorCode: event.error?.code ?? 'unknown',
    finishedAt,
  };
}

/** Whether a job is over and done with, as "clear finished" sees it. */
export function isFinishedJob(status: JobState['status']): boolean {
  return status === 'completed' || status === 'cancelled';
}

/** The jobs in the order the ids name them; an id it does not know is skipped, a job it leaves out keeps its place at the end. */
export function reordered(jobs: ReadonlyMap<string, JobState>, ids: readonly string[]): JobState[] {
  const named = ids.flatMap((id) => {
    const job = jobs.get(id);
    return job === undefined ? [] : [job];
  });
  const rest = [...jobs.values()].filter((job) => !ids.includes(job.spec.id));

  return [...named, ...rest];
}
