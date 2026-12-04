import type { JobState } from '@contracts';
import * as queueDisk from './job-queue-disk';

/** The queue on disk: written after each transition, one write after another, and once more on the way out. */
export class QueueFile {
  private readonly file: string;
  private writes: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(file: string) {
    this.file = file;
  }

  read(): Promise<JobState[]> {
    return queueDisk.readQueueFile(this.file);
  }

  save(jobs: readonly JobState[]): void {
    const snapshot = JSON.stringify(jobs);

    this.writes = this.writes
      .then(() => queueDisk.writeQueueFile(this.file, snapshot, () => this.closed))
      .catch((error: unknown) => {
        if (!this.closed) {
          console.error('[jobs] could not save the queue:', error);
        }
      });
  }

  /** Settles once every write asked for so far is done. */
  saved(): Promise<void> {
    return this.writes;
  }

  /** The last write, at once: the app is closing. */
  close(jobs: readonly JobState[]): void {
    this.closed = true;
    queueDisk.flushQueueFileSync(this.file, jobs);
  }
}
