import path from 'node:path';
import type { BackendEvent, JobSpec, JobState } from '@contracts';
import * as queueDisk from './job-queue-disk';
import {
  applyJobPatch,
  BACKEND_LOST_ERROR,
  cancelledPatch,
  donePatch,
  failedPatch,
  isOpenJob,
  isRetryableJob,
  type JobLifecycleEvent,
  type JobStoreEvents,
  progressPatch,
} from './job-transitions';
import type { PipelineClient } from './pipeline';
import { PipelineError } from './pipeline-error';

type JobStoreOptions = { pipeline: PipelineClient; dataDir: string } & JobStoreEvents;

/** Serial GPU job queue with disk persistence and backend lifecycle handling. */
export class JobStore {
  private readonly pipeline: PipelineClient;
  private readonly events: JobStoreEvents;
  private readonly file: string;
  private readonly jobs = new Map<string, JobState>();
  private activeId: string | null = null;
  private writes: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(options: JobStoreOptions) {
    this.pipeline = options.pipeline;
    this.file = path.join(options.dataDir, 'queue.json');
    this.events = options;
    this.pipeline.on('event', (event) => this.onEvent(event));
    this.pipeline.on('status', (connected) => this.onStatus(connected));
  }

  async load(): Promise<void> {
    for (const state of await queueDisk.readQueueFile(this.file)) {
      this.jobs.set(state.spec.id, state);
    }

    this.pump();
  }

  saved(): Promise<void> {
    return this.writes;
  }

  list(): JobState[] {
    return [...this.jobs.values()].sort((a, b) => a.spec.createdAt - b.spec.createdAt);
  }

  get(id: string): JobState | undefined {
    return this.jobs.get(id);
  }

  create(spec: JobSpec): JobState {
    const state = queueDisk.createQueuedJobState(spec);

    this.jobs.set(spec.id, state);
    this.persist();
    this.events.onUpdate(state);
    this.pump();

    return state;
  }

  cancel(id: string): void {
    const job = this.jobs.get(id);

    if (job === undefined || !isOpenJob(job.status)) {
      return;
    }

    if (job.status === 'running') {
      void this.pipeline
        .call('job.cancel', { jobId: id })
        .catch((error: unknown) =>
          console.error('[jobs] could not reach the backend to cancel:', error),
        );
    }

    this.patch(id, cancelledPatch());
  }

  remove(id: string): void {
    this.cancel(id);
    this.jobs.delete(id);
    this.persist();
    this.events.onRemoved(id);
  }

  retry(id: string): JobState | undefined {
    const job = this.jobs.get(id);

    if (job === undefined || !isRetryableJob(job.status)) {
      return undefined;
    }

    this.patch(id, queueDisk.RETRY_JOB_PATCH);
    this.pump();

    return this.jobs.get(id);
  }

  dispose(): void {
    this.disposed = true;
    this.activeId = null;
    queueDisk.flushQueueFileSync(this.file, this.list());
  }

  private pump(): void {
    const next =
      this.disposed || this.activeId !== null
        ? undefined
        : this.list().find((job) => job.status === 'queued');

    if (next === undefined) {
      return;
    }

    this.activeId = next.spec.id;
    this.patch(next.spec.id, { status: 'running', startedAt: Date.now() }, true);

    void this.pipeline.call('job.run', { spec: next.spec }).then(
      () => undefined,
      (error: unknown) => this.refused(next.spec.id, error),
    );
  }

  private refused(id: string, error: unknown): void {
    if (this.activeId === id) {
      this.activeId = null;
    }

    if (this.jobs.get(id)?.status !== 'running') {
      return;
    }

    const message = error instanceof Error ? error.message : String(error);
    const code = error instanceof PipelineError ? error.code : 'unknown';
    this.patch(id, failedPatch(message, code), true);
    this.pump();
  }

  private onEvent(event: BackendEvent): void {
    if (event.type === 'engine.progress') {
      this.events.onEngineProgress(event.buildId, event.phase);
      return;
    }

    if (event.type === 'job.log') {
      this.events.onLog(event.jobId, event.line);
      return;
    }

    if (event.type !== 'ready') {
      this.onJobEvent(event);
    }
  }

  private onJobEvent(event: JobLifecycleEvent): void {
    const job = this.jobs.get(event.jobId);

    if (event.type === 'job.done') {
      this.onJobDone(event, job !== undefined);
      return;
    }

    if (job?.status !== 'running') {
      return;
    }

    if (event.type === 'job.stage' && this.activeId === event.jobId) {
      this.patch(event.jobId, { stage: event.stage });
      return;
    }

    if (event.type === 'job.progress') {
      this.patch(event.jobId, progressPatch(event));
    }
  }

  private onJobDone(event: Extract<BackendEvent, { type: 'job.done' }>, present: boolean): void {
    if (this.activeId !== event.jobId) {
      return;
    }

    this.activeId = null;

    if (present) {
      this.patch(event.jobId, donePatch(event), true);
    }

    this.pump();
  }

  private onStatus(connected: boolean): void {
    this.events.onPipelineStatus(connected);

    if (connected) {
      this.pump();
      return;
    }

    const id = this.activeId;
    this.activeId = null;

    if (id !== null && this.jobs.get(id)?.status === 'running') {
      this.patch(id, failedPatch(BACKEND_LOST_ERROR, 'disconnected'), true);
    }
  }

  private patch(id: string, partial: Partial<JobState>, persist = false): void {
    const current = this.jobs.get(id);
    const next = current === undefined ? null : applyJobPatch(current, partial);

    if (current === undefined || next === null) {
      return;
    }

    const wasRunning = current.status === 'running';
    this.jobs.set(id, next);

    if (persist) {
      this.persist();
    }

    this.events.onUpdate(next);

    if (wasRunning !== (next.status === 'running')) {
      this.events.onActivity(next.status === 'running');
    }
  }

  private persist(): void {
    const snapshot = JSON.stringify(this.list());
    this.writes = this.writes
      .then(() => queueDisk.writeQueueFile(this.file, snapshot, () => this.disposed))
      .catch((error: unknown) => {
        if (!this.disposed) {
          console.error('[jobs] could not save the queue:', error);
        }
      });
  }
}
