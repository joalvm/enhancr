import fs from 'node:fs';
import path from 'node:path';
import {
  type JobSpec,
  type JobState,
  type JobStatus,
  jobStateSchema,
  jobStatusSchema,
} from '@contracts';
import type { PipelineClient } from './pipeline';

type JobStoreEvents = {
  onUpdate: (state: JobState) => void;
  onRemoved: (id: string) => void;
  onLog: (id: string, line: string) => void;
  onPipelineStatus: (connected: boolean) => void;
};

type JobStoreOptions = {
  pipeline: PipelineClient;
  dataDir: string;
} & JobStoreEvents;

const initialState = (spec: JobSpec): JobState => ({
  spec,
  status: 'queued',
  progress: 0,
  fps: null,
  etaSeconds: null,
  currentFrame: null,
  totalFrames: null,
  error: null,
  startedAt: null,
  finishedAt: null,
});

/**
 * The queue. Interface: create/cancel/remove/retry/list/pump.
 *
 * Deep module: state transitions, persistence, pipeline plumbing (build
 * engines, run jobs, watch progress events) and the single-flight dispatch
 * loop all live behind it. Callers — IPC handlers and the window — only see
 * JobState snapshots pushed through `onUpdate`.
 */
export class JobStore {
  private readonly jobs = new Map<string, JobState>();
  private dispatching = false;

  constructor(private readonly options: JobStoreOptions) {
    options.pipeline.on('event', (event) => {
      if (event.type === 'job.progress') {
        this.patch(event.jobId, {
          status: 'running',
          progress: event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0,
          currentFrame: event.frame,
          totalFrames: event.totalFrames,
          fps: event.fps,
          etaSeconds: event.etaSeconds,
        });
      } else if (event.type === 'job.log') {
        this.options.onLog(event.jobId, event.line);
      } else if (event.type === 'job.done') {
        this.patch(event.jobId, {
          status: event.ok ? 'completed' : 'failed',
          progress: event.ok ? 1 : (this.jobs.get(event.jobId)?.progress ?? 0),
          error: event.error ?? null,
          finishedAt: Date.now(),
        });
        const done = this.jobs.get(event.jobId);
        if (done) this.options.onUpdate(done);
        this.pump();
      }
    });

    options.pipeline.on('status', (connected) => {
      this.options.onPipelineStatus(connected);
    });
  }

  load(): void {
    const file = path.join(this.options.dataDir, 'queue.json');
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as unknown;
      const parsed = jobStateSchema.array().safeParse(raw);
      if (!parsed.success) return;
      // Anything not completed/cancelled/failed when the app died is queued again.
      for (const state of parsed.data) {
        const status: JobStatus = state.status === 'running' ? 'queued' : state.status;
        this.jobs.set(state.spec.id, { ...state, status });
      }
    } catch {
      // first run or corrupted file — start empty
    }
  }

  private persist(): void {
    const file = path.join(this.options.dataDir, 'queue.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...this.jobs.values()]));
    fs.renameSync(tmp, file);
  }

  list(): JobState[] {
    return [...this.jobs.values()];
  }

  get(id: string): JobState | undefined {
    return this.jobs.get(id);
  }

  runningCount(): number {
    return [...this.jobs.values()].filter((j) => j.status === 'running').length;
  }

  create(spec: JobSpec): JobState {
    const state = initialState(spec);
    this.jobs.set(spec.id, state);
    this.persist();
    this.options.onUpdate(state);
    this.pump();
    return state;
  }

  cancel(id: string): void {
    const state = this.jobs.get(id);
    if (state?.status !== 'running') return;
    void this.options.pipeline.call('job.cancel', { jobId: id }).catch(() => {});
    this.patch(id, { status: 'cancelled', finishedAt: Date.now() });
  }

  remove(id: string): void {
    this.cancel(id);
    this.jobs.delete(id);
    this.persist();
    // Deletion is not a patch — the renderer must drop the card, not upsert it.
    this.options.onRemoved(id);
  }

  retry(id: string): JobState | undefined {
    const state = this.jobs.get(id);
    if (state?.status !== 'failed') return undefined;
    const revived = { ...state, status: 'queued' as JobStatus, error: null };
    this.jobs.set(id, revived);
    this.persist();
    this.options.onUpdate(revived);
    this.pump();
    return revived;
  }

  /** Serial dispatch: one job at a time keeps the GPU saturated without contention. */
  pump(): void {
    if (this.dispatching || this.runningCount() > 0) return;
    const next = [...this.jobs.values()]
      .filter((j) => j.status === 'queued')
      .sort((a, b) => a.spec.createdAt - b.spec.createdAt)[0];
    if (!next) return;

    this.dispatching = true;
    this.patch(next.spec.id, { status: 'running', startedAt: Date.now() });

    void this.options.pipeline
      .call('job.run', { spec: next.spec })
      .catch((error: unknown) => {
        this.patch(next.spec.id, {
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
          finishedAt: Date.now(),
        });
        const failed = this.jobs.get(next.spec.id);
        if (failed) this.options.onUpdate(failed);
      })
      .finally(() => {
        this.dispatching = false;
        this.pump();
      });
  }

  private patch(id: string, partial: Partial<JobState>): void {
    const state = this.jobs.get(id);
    if (!state) return;
    const next = { ...state, ...partial };
    const parsed = jobStateSchema.safeParse(next);
    if (!parsed.success) return;
    this.jobs.set(id, parsed.data);
    this.persist();
    this.options.onUpdate(parsed.data);
  }
}

export { jobStatusSchema };
