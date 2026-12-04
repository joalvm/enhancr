import type { QueueMode, QueueState, WhenDone } from '@contracts';
import type { JobStoreEvents } from './job-transitions';

type ControlEvents = Pick<JobStoreEvents, 'onQueueState' | 'onDrained'>;

/**
 * Whether the queue runs, what happens once it runs dry, and who else holds
 * the GPU. It says when the next job may start; the job store starts it.
 */
export class QueueControl {
  private readonly events: ControlEvents;
  /** Asks the store to start the next job, if it may. */
  private readonly next: () => void;
  private mode: QueueMode = 'idle';
  private whenDone: WhenDone = 'nothing';
  /** Whoever holds the GPU besides the queue — a preview — keeps the next job from starting. */
  private holds = 0;
  /** A job started since the queue last ran dry: only then is running dry news. */
  private worked = false;

  constructor(events: ControlEvents, next: () => void) {
    this.events = events;
    this.next = next;
  }

  get current(): QueueMode {
    return this.mode;
  }

  state(): QueueState {
    return { mode: this.mode, whenDone: this.whenDone };
  }

  /** The queue runs and nobody else holds the GPU. */
  mayStart(): boolean {
    return this.mode === 'running' && this.holds === 0;
  }

  set(mode: QueueMode): void {
    this.mode = mode;
    this.events.onQueueState(this.state());
    this.next();
  }

  /** Wakes the queue for work that is waiting: an idle queue starts, a paused one stays paused. */
  wake(): void {
    if (this.mode === 'idle') {
      this.set('running');
    } else {
      this.next();
    }
  }

  setWhenDone(whenDone: WhenDone): void {
    this.whenDone = whenDone;
    this.events.onQueueState(this.state());
  }

  /** Keeps the queue from starting its next job until the returned release is called. */
  hold(): () => void {
    this.holds += 1;
    let released = false;

    return () => {
      if (!released) {
        released = true;
        this.holds -= 1;
        this.next();
      }
    };
  }

  started(): void {
    this.worked = true;
  }

  /** Nothing left to take: the queue stops, and what was asked for the end happens once. */
  drained(): void {
    const { whenDone, worked } = this;

    this.mode = 'idle';
    this.worked = false;
    this.whenDone = 'nothing';
    this.events.onQueueState(this.state());

    if (worked && whenDone !== 'nothing') {
      this.events.onDrained(whenDone);
    }
  }
}
