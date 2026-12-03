import { type BackendEvent, type JobErrorCode, type JobState, jobStateSchema } from '@contracts';

type EnginePhase = Extract<BackendEvent, { type: 'engine.progress' }>['phase'];
export type JobLifecycleEvent = Extract<
  BackendEvent,
  { type: 'job.stage' | 'job.progress' | 'job.done' }
>;

export type JobStoreEvents = {
  onUpdate: (state: JobState) => void;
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
