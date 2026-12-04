import type { JobState } from '@contracts';
import { applyJobPatch, type JobStoreEvents, reordered } from './job-transitions';
import { QueueFile } from './queue-file';

type TableEvents = Pick<JobStoreEvents, 'onUpdate' | 'onRemoved' | 'onOrdered' | 'onActivity'>;

/** The jobs in queue order, as saved on disk: every change is told, and written when it matters. */
export class JobTable {
  private readonly disk: QueueFile;
  private readonly events: TableEvents;
  private jobs = new Map<string, JobState>();

  constructor(file: string, events: TableEvents) {
    this.disk = new QueueFile(file);
    this.events = events;
  }

  async load(): Promise<void> {
    for (const state of await this.disk.read()) {
      this.jobs.set(state.spec.id, state);
    }
  }

  list(): JobState[] {
    return [...this.jobs.values()];
  }

  get(id: string): JobState | undefined {
    return this.jobs.get(id);
  }

  has(id: string): boolean {
    return this.jobs.has(id);
  }

  add(state: JobState): void {
    this.jobs.set(state.spec.id, state);
    this.save();
    this.events.onUpdate(state);
  }

  delete(id: string): void {
    this.jobs.delete(id);
    this.save();
    this.events.onRemoved(id);
  }

  order(ids: readonly string[]): void {
    this.jobs = new Map(reordered(this.jobs, ids).map((job) => [job.spec.id, job]));
    this.save();
    this.events.onOrdered([...this.jobs.keys()]);
  }

  /** Changes one job and tells it; `persist` also writes the queue, for a transition. */
  patch(id: string, partial: Partial<JobState>, persist = false): void {
    const current = this.jobs.get(id);
    const next = current === undefined ? null : applyJobPatch(current, partial);

    if (current === undefined || next === null) {
      return;
    }

    const wasRunning = current.status === 'running';
    this.jobs.set(id, next);

    if (persist) {
      this.save();
    }

    this.events.onUpdate(next);

    if (wasRunning !== (next.status === 'running')) {
      this.events.onActivity(next.status === 'running');
    }
  }

  saved(): Promise<void> {
    return this.disk.saved();
  }

  close(): void {
    this.disk.close(this.list());
  }

  private save(): void {
    this.disk.save(this.list());
  }
}
