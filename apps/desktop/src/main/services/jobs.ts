import fs, { promises as fsp } from 'node:fs';
import path from 'node:path';
import {
  type BackendEvent,
  type JobSpec,
  type JobState,
  type JobStatus,
  jobStateSchema,
} from '@contracts';
import type { PipelineClient } from './pipeline';

type EnginePhase = Extract<BackendEvent, { type: 'engine.progress' }>['phase'];

type JobStoreEvents = {
  onUpdate: (state: JobState) => void;
  onRemoved: (id: string) => void;
  onLog: (id: string, line: string) => void;
  onPipelineStatus: (connected: boolean) => void;
  onEngineProgress: (buildId: string, phase: EnginePhase) => void;
  /** Whether a job is running — the app keeps the machine awake while one does. */
  onActivity: (running: boolean) => void;
};

type JobStoreOptions = {
  pipeline: PipelineClient;
  dataDir: string;
} & JobStoreEvents;

const OPEN: readonly JobStatus[] = ['queued', 'running'];
const BACKEND_LOST = 'The backend disconnected while the job was running';

/**
 * The queue. Interface: load/list/get, create/cancel/remove/retry, dispose.
 *
 * Deep module: state transitions, persistence and the pipeline plumbing all
 * live behind it. Callers — IPC handlers and the window — only see JobState
 * snapshots pushed through `onUpdate`. One job holds the GPU at a time: the
 * next one is sent when the backend confirms the previous one is over, not
 * when the user is told it is.
 */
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
    this.events = {
      onUpdate: options.onUpdate,
      onRemoved: options.onRemoved,
      onLog: options.onLog,
      onPipelineStatus: options.onPipelineStatus,
      onEngineProgress: options.onEngineProgress,
      onActivity: options.onActivity,
    };
    this.pipeline.on('event', (event) => this.onEvent(event));
    this.pipeline.on('status', (connected) => this.onStatus(connected));
  }

  private async readQueue(): Promise<void> {
    let raw: unknown;

    try {
      raw = JSON.parse(await fsp.readFile(this.file, 'utf-8')) as unknown;
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';

      if (!missing) {
        console.error('[jobs] the queue file is unreadable, starting empty:', error);
      }

      return;
    }

    if (!Array.isArray(raw)) {
      console.error('[jobs] the queue file is not a list, starting empty');

      return;
    }

    for (const entry of raw) {
      const parsed = jobStateSchema.safeParse(entry);

      if (!parsed.success) {
        // One unreadable job must not take the whole queue down.
        console.error('[jobs] dropping an unreadable job:', parsed.error.message);

        continue;
      }

      const state = parsed.data;
      this.jobs.set(state.spec.id, {
        ...state,
        status: state.status === 'running' ? 'queued' : state.status,
        stage: null,
      });
    }
  }

  async load(): Promise<void> {
    await this.readQueue();

    // The backend may announce itself before the file is read: nothing could
    // be dispatched until the jobs were known.
    this.pump();
  }

  /** Resolves once every save queued so far is on disk. */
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
    const state: JobState = {
      spec,
      status: 'queued',
      stage: null,
      progress: 0,
      fps: null,
      etaSeconds: null,
      currentFrame: null,
      totalFrames: null,
      error: null,
      startedAt: null,
      finishedAt: null,
    };

    this.jobs.set(spec.id, state);
    this.persist();
    this.events.onUpdate(state);
    this.pump();

    return state;
  }

  cancel(id: string): void {
    const job = this.jobs.get(id);

    if (job === undefined || !OPEN.includes(job.status)) {
      return;
    }

    if (job.status === 'running') {
      void this.pipeline
        .call('job.cancel', { jobId: id })
        .catch((error: unknown) =>
          console.error('[jobs] could not reach the backend to cancel:', error),
        );
    }

    // Told at once; the GPU is released when the backend confirms with job.done.
    this.patch(id, { status: 'cancelled', stage: null, error: null, finishedAt: Date.now() });
  }

  remove(id: string): void {
    this.cancel(id);
    this.jobs.delete(id);
    this.persist();
    // Deletion is not a patch — the renderer must drop the card, not upsert it.
    this.events.onRemoved(id);
  }

  retry(id: string): JobState | undefined {
    const job = this.jobs.get(id);

    if (job === undefined || (job.status !== 'failed' && job.status !== 'cancelled')) {
      return undefined;
    }

    this.patch(id, {
      status: 'queued',
      progress: 0,
      fps: null,
      etaSeconds: null,
      currentFrame: null,
      totalFrames: null,
      error: null,
      startedAt: null,
      finishedAt: null,
      stage: null,
    });
    this.pump();

    return this.jobs.get(id);
  }

  /** Nothing more is dispatched; what is on disk matches what is in memory. */
  dispose(): void {
    this.disposed = true;
    this.activeId = null;

    try {
      // Synchronous on purpose: the app is on its way out and this is the last write.
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.list()), 'utf-8');
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch (error) {
      console.error('[jobs] could not save the queue on the way out:', error);
    }
  }

  private pump(): void {
    if (this.disposed || this.activeId !== null) {
      return;
    }

    const next = this.list().find((job) => job.status === 'queued');

    if (next === undefined) {
      return;
    }

    const id = next.spec.id;
    this.activeId = id;
    this.patch(id, { status: 'running', startedAt: Date.now() }, true);

    this.pipeline.call('job.run', { spec: next.spec }).then(
      () => undefined, // accepted: the job reports from here on
      (error: unknown) => this.refused(id, error),
    );
  }

  private refused(id: string, error: unknown): void {
    if (this.activeId === id) {
      this.activeId = null; // the backend never started it: the GPU is not held
    }

    const job = this.jobs.get(id);

    if (job === undefined || job.status !== 'running') {
      // Already settled with a better reason (the backend died) or cancelled by the user.
      return;
    }

    this.patch(id, { status: 'failed', error: messageOf(error), finishedAt: Date.now() }, true);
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

    if (event.type === 'ready') {
      return;
    }

    const job = this.jobs.get(event.jobId);

    if (job === undefined) {
      // Removed while it ran: its end still releases the GPU for the next one.
      if (event.type === 'job.done' && this.activeId === event.jobId) {
        this.activeId = null;
        this.pump();
      }

      return;
    }

    if (event.type === 'job.stage') {
      if (this.activeId === event.jobId && job.status === 'running') {
        this.patch(event.jobId, { stage: event.stage });
      }

      return;
    }

    if (event.type === 'job.progress') {
      if (job.status === 'running') {
        this.patch(event.jobId, {
          progress: event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0,
          currentFrame: event.frame,
          totalFrames: event.totalFrames,
          fps: event.fps,
          etaSeconds: event.etaSeconds,
        });
      }

      return;
    }

    this.finished(event);
  }

  private finished(event: Extract<BackendEvent, { type: 'job.done' }>): void {
    if (this.activeId !== event.jobId) {
      return; // the end of a job this store is no longer waiting on
    }

    this.activeId = null;
    const finishedAt = Date.now();

    if (event.ok) {
      this.patch(
        event.jobId,
        { status: 'completed', progress: 1, stage: null, error: null, finishedAt },
        true,
      );
    } else if (event.error?.code === 'cancelled') {
      this.patch(event.jobId, { status: 'cancelled', stage: null, error: null, finishedAt }, true);
    } else {
      this.patch(
        event.jobId,
        {
          status: 'failed',
          stage: null,
          error: event.error?.message ?? 'The job failed',
          finishedAt,
        },
        true,
      );
    }

    this.pump();
  }

  private onStatus(connected: boolean): void {
    this.events.onPipelineStatus(connected);

    if (!connected) {
      this.failActive();

      return;
    }

    this.pump();
  }

  private failActive(): void {
    const id = this.activeId;
    this.activeId = null;

    if (id === null) {
      return;
    }

    const job = this.jobs.get(id);

    if (job !== undefined && job.status === 'running') {
      this.patch(
        id,
        { status: 'failed', stage: null, error: BACKEND_LOST, finishedAt: Date.now() },
        true,
      );
    }
  }

  private patch(id: string, partial: Partial<JobState>, persist = false): void {
    const current = this.jobs.get(id);

    if (current === undefined) {
      return;
    }

    const next = jobStateSchema.safeParse({ ...current, ...partial });

    if (!next.success) {
      console.error('[jobs] an update did not describe a job, dropped:', next.error.message);

      return;
    }

    const wasRunning = current.status === 'running';
    this.jobs.set(id, next.data);

    if (persist) {
      this.persist();
    }

    this.events.onUpdate(next.data);

    if (wasRunning !== (next.data.status === 'running')) {
      this.events.onActivity(next.data.status === 'running');
    }
  }

  private persist(): void {
    const snapshot = JSON.stringify(this.list());
    this.writes = this.writes
      .then(() => this.writeQueue(snapshot))
      .catch((error: unknown) => {
        if (!this.disposed) {
          console.error('[jobs] could not save the queue:', error);
        }
      });
  }

  private async writeQueue(snapshot: string): Promise<void> {
    await fsp.mkdir(path.dirname(this.file), { recursive: true });
    await fsp.writeFile(`${this.file}.tmp`, snapshot, 'utf-8');

    if (this.disposed) {
      // The exit write owns the file from here, and it is newer.
      await fsp.rm(`${this.file}.tmp`, { force: true });

      return;
    }

    await fsp.rename(`${this.file}.tmp`, this.file);
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
