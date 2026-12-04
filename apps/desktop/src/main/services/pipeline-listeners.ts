import type { BackendEvent } from '@contracts';
import type { PipelineEvents } from './pipeline-framing';

/**
 * Everyone who listens to the backend. Several services hear the same events —
 * the queue and the preview both follow `job.*` — so a new listener joins the
 * others instead of taking their place.
 */
export class PipelineListeners {
  private readonly events = new Set<PipelineEvents['event']>();
  private readonly statuses = new Set<PipelineEvents['status']>();

  constructor(initial: Partial<PipelineEvents> = {}) {
    if (initial.event !== undefined) {
      this.events.add(initial.event);
    }

    if (initial.status !== undefined) {
      this.statuses.add(initial.status);
    }
  }

  add<K extends keyof PipelineEvents>(key: K, listener: PipelineEvents[K]): void {
    const set = this.setOf(key) as Set<PipelineEvents[K]>;
    set.add(listener);
  }

  event(event: BackendEvent): void {
    for (const listener of this.events) {
      listener(event);
    }
  }

  status(connected: boolean): void {
    for (const listener of this.statuses) {
      listener(connected);
    }
  }

  private setOf(key: keyof PipelineEvents): Set<PipelineEvents[keyof PipelineEvents]> {
    return (key === 'event' ? this.events : this.statuses) as Set<
      PipelineEvents[keyof PipelineEvents]
    >;
  }
}
