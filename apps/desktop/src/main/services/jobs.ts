import path from 'node:path';
import type { BackendEvent, JobSpec, JobState, QueueState, WhenDone } from '@contracts';
import * as queueDisk from './job-queue-disk';
import { JobTable } from './job-table';
import {
  BACKEND_LOST_ERROR,
  cancelledPatch,
  donePatch,
  failedPatch,
  isFinishedJob,
  isOpenJob,
  isRetryableJob,
  type JobLifecycleEvent,
  type JobStoreEvents,
  progressPatch,
} from './job-transitions';
import type { PipelineClient } from './pipeline';
import { PipelineError } from './pipeline-error';
import { QueueControl } from './queue-control';

type JobStoreOptions = { pipeline: PipelineClient; dataDir: string } & JobStoreEvents;

/** Serial GPU job queue with disk persistence, a pause that holds the running job, and backend lifecycle handling. */
export class JobStore {
  private readonly pipeline: PipelineClient;
  private readonly events: JobStoreEvents;
  private readonly jobs: JobTable;
  private activeId: string | null = null;
  private readonly control: QueueControl;
  private disposed = false;

  constructor(options: JobStoreOptions) {
    this.pipeline = options.pipeline;
    this.jobs = new JobTable(path.join(options.dataDir, 'queue.json'), options);
    this.events = options;
    this.control = new QueueControl(options, () => this.pump());
    this.pipeline.on('event', (event) => this.onEvent(event));
    this.pipeline.on('status', (connected) => this.onStatus(connected));
  }

  /** The saved queue, picked up where the app left it: work waiting means the queue runs. */
  async load(): Promise<void> {
    await this.jobs.load();

    this.control.set(this.list().some((job) => job.status === 'queued') ? 'running' : 'idle');
  }

  saved(): Promise<void> {
    return this.jobs.saved();
  }

  list(): JobState[] {
    return this.jobs.list();
  }

  get(id: string): JobState | undefined {
    return this.jobs.get(id);
  }

  state(): QueueState {
    return this.control.state();
  }

  /** Whether a job is on the GPU right now. */
  get busy(): boolean {
    return this.activeId !== null;
  }

  create(spec: JobSpec, start: boolean): JobState {
    const state = queueDisk.createQueuedJobState(spec);

    this.jobs.add(state);

    if (start) {
      this.setPaused(false);
    }

    return state;
  }

  cancel(id: string): void {
    const job = this.jobs.get(id);

    if (job === undefined || !isOpenJob(job.status)) {
      return;
    }

    if (job.status === 'running') {
      this.tell('job.cancel', id);
    }

    this.jobs.patch(id, cancelledPatch());
  }

  remove(id: string): void {
    this.cancel(id);
    this.jobs.delete(id);
  }

  clearFinished(): void {
    for (const job of this.list().filter((entry) => isFinishedJob(entry.status))) {
      this.remove(job.spec.id);
    }
  }

  reorder(ids: readonly string[]): void {
    this.jobs.order(ids);
  }

  retry(id: string): JobState | undefined {
    const job = this.jobs.get(id);

    if (job === undefined || !isRetryableJob(job.status)) {
      return undefined;
    }

    this.jobs.patch(id, queueDisk.RETRY_JOB_PATCH);

    // Trying again is asking for it to run: an idle queue starts, a paused one stays paused.
    if (this.control.current === 'idle') {
      this.control.set('running');
    } else {
      this.pump();
    }

    return this.jobs.get(id);
  }

  /** Paused holds the running job where it stands and starts nothing new; going again picks up from there. */
  setPaused(paused: boolean): void {
    // Idle counts as not paused but is not running either: starting it must not be skipped.
    if (this.control.current === (paused ? 'paused' : 'running')) {
      return;
    }

    if (this.activeId !== null) {
      this.tell(paused ? 'job.pause' : 'job.resume', this.activeId);
    }

    this.control.set(paused ? 'paused' : 'running');
  }

  setWhenDone(whenDone: WhenDone): void {
    this.control.setWhenDone(whenDone);
  }

  /** Keeps the queue from starting its next job until the returned release is called. */
  hold(): () => void {
    return this.control.hold();
  }

  dispose(): void {
    this.disposed = true;
    this.activeId = null;
    this.jobs.close();
  }

  /** Starts the next waiting job; with the backend down or not yet announced, waiting work stays queued until `onStatus(true)`. */
  private pump(): void {
    if (this.disposed || this.activeId !== null || !this.control.mayStart()) {
      return;
    }

    if (!this.pipeline.connected) {
      return;
    }

    const next = this.list().find((job) => job.status === 'queued');

    if (next === undefined) {
      this.control.drained();
      return;
    }

    this.activeId = next.spec.id;
    this.control.started();
    this.jobs.patch(next.spec.id, { status: 'running', startedAt: Date.now() }, true);

    void this.pipeline.call('job.run', { spec: next.spec }).then(
      () => undefined,
      (error: unknown) => this.refused(next.spec.id, error),
    );
  }

  private tell(command: 'job.cancel' | 'job.pause' | 'job.resume', jobId: string): void {
    void this.pipeline
      .call(command, { jobId })
      .catch((error: unknown) =>
        console.error(`[jobs] could not reach the backend (${command}):`, error),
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
    this.jobs.patch(id, failedPatch(message, code), true);
    this.pump();
  }

  private onEvent(event: BackendEvent): void {
    if (event.type === 'engine.progress') {
      this.events.onEngineProgress(event.buildId, event.phase);
    } else if (event.type === 'job.log' && this.jobs.has(event.jobId)) {
      this.events.onLog(event.jobId, event.line);
    } else if (event.type !== 'ready' && event.type !== 'job.log') {
      this.onJobEvent(event);
    }
  }

  private onJobEvent(event: JobLifecycleEvent): void {
    const job = this.jobs.get(event.jobId);

    if (event.type === 'job.done') {
      this.onJobDone(event, job !== undefined);
    } else if (job?.status !== 'running') {
      return;
    } else if (event.type === 'job.stage' && this.activeId === event.jobId) {
      this.jobs.patch(event.jobId, { stage: event.stage });
    } else if (event.type === 'job.progress') {
      this.jobs.patch(event.jobId, progressPatch(event));
    }
  }

  private onJobDone(event: Extract<BackendEvent, { type: 'job.done' }>, present: boolean): void {
    if (this.activeId !== event.jobId) {
      return;
    }

    this.activeId = null;

    if (present) {
      this.jobs.patch(event.jobId, donePatch(event), true);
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
      this.jobs.patch(id, failedPatch(BACKEND_LOST_ERROR, 'disconnected'), true);
    }
  }
}
