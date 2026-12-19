import type { BackendEvent, BlockWanted, JobFailure } from '@contracts';
import type { PipelineClient } from './pipeline';
import { PipelineError } from './pipeline-error';
import type { Material } from './processing-material';
import { askingOf, type Ended, type ExportOrder, idOf, saidOf, type Unit } from './processing-unit';

/** How long to wait before asking again for a unit the backend could not take: it has other work on the card. */
export const BUSY_RETRY_MS = 2000;

/** The line whose place on the card this holds, and what it needs to be asked and told. */
export type CardLine = {
  /** Whether a unit may be asked for now: not while the line is being handed over, nor when none stands. */
  mayStart(): boolean;
  /** What comes next in the line, if anything: the first block waiting, or the export once they are all made. */
  next(): Unit | null;
  /** Whether the line still asks for the unit: only what it does waits for a card that is taken. */
  wants(unit: Unit): boolean;
  /** What the card holds changed without ending — it moved on, or it was let go of: the line tells its state again. */
  moved(): void;
  /** The unit the backend had ended, one way or another. */
  settled(unit: Unit, ended: Ended): void;
};

/**
 * The unit on the card. One only waiting for it can be let go of; once the backend has the request
 * it is left to finish — nothing interrupts it. What the backend says of it counts from the
 * request, not from the answer: the two may arrive together.
 */
type Held =
  | { phase: 'asked'; unit: Unit; id: string; progress: number }
  | { phase: 'waiting'; unit: Unit; retry: NodeJS.Timeout };

/** How the backend that went away while it had a unit is said to have failed it. */
const LOST: JobFailure = {
  code: 'disconnected',
  message: 'The backend disconnected before it said how it ended',
};

type CardOptions = {
  pipeline: PipelineClient;
  line: CardLine;
};

/**
 * The line's place on the backend's card. It holds one unit at a time: it asks for it, hears how
 * it goes, asks again while the backend has no card for it — the backend says `busy`, and nothing
 * names when it stops being so — and gives it up when the backend goes away.
 */
export class CardHolder {
  private readonly pipeline: PipelineClient;
  private readonly line: CardLine;
  private held: Held | null = null;
  /** What a block is asked with: the line's material, as the line last handed it over. */
  private material: Material = { steps: [], recipe: '', folder: '' };
  private closed = false;

  constructor(options: CardOptions) {
    this.pipeline = options.pipeline;
    this.line = options.line;
    options.pipeline.on('event', (event) => this.hear(event));
    options.pipeline.on('status', (connected) => this.gone(connected));
  }

  /** Takes the next unit of the line, if the card is free and the line says the moment is right. */
  takeNext(material: Material): void {
    this.material = material;

    if (this.closed || this.held !== null || !this.line.mayStart()) {
      return;
    }

    const next = this.line.next();

    if (next !== null) {
      this.ask(next);
      this.line.moved();
    }
  }

  /** The block the backend is making and how far it is; null when the card holds none being made. */
  making(): { block: BlockWanted; progress: number } | null {
    const held = this.held;

    return held?.phase === 'asked' && held.unit.kind === 'block'
      ? { block: held.unit.block, progress: held.progress }
      : null;
  }

  /** A unit only waiting for the card is let go of, the line being changed under it; one the backend has is left to finish. */
  letGo(): void {
    const held = this.held;

    if (held?.phase === 'waiting') {
      clearTimeout(held.retry);
      this.held = null;
    }
  }

  /** An export stopped while the backend had it: the backend is told to stop, and what it says of it from now on counts for nothing. */
  takeBack(order: ExportOrder): void {
    const held = this.held;

    if (held?.phase === 'asked' && held.unit.kind === 'export' && held.unit.order === order) {
      this.held = null;
      void this.pipeline
        .call('export.cancel', { exportId: held.id })
        .catch((error: unknown) =>
          console.error('[processing] could not reach the backend (export.cancel):', error),
        );
    }
  }

  /** The app is going away: nothing is asked again, and nothing that arrives late counts. */
  close(): void {
    this.letGo();
    this.closed = true;
  }

  private ask(unit: Unit): void {
    const id = idOf(unit);

    this.held = { phase: 'asked', unit, id, progress: 0 };

    // Only a refusal needs hearing here: how it goes is said in events, which may come first.
    const asking = askingOf(unit, id, this.material);
    void this.pipeline.call(asking.cmd, asking.payload).then(
      () => undefined,
      (error: unknown) => this.refused(id, error),
    );
  }

  private refused(id: string, error: unknown): void {
    const held = this.held;

    if (this.closed || held?.phase !== 'asked' || held.id !== id) {
      return; // one that already ended, or another line's
    }

    const why = failureOf(error);

    if (why.code !== 'busy' && why.code !== 'disconnected') {
      this.held = null;
      this.line.settled(held.unit, { ok: false, error: why });

      return;
    }

    // Only what the line still asks for waits for the card — and while another line is on its
    // way, not even that: the line that lands decides what is asked next.
    this.held = null;

    if (this.line.mayStart() && this.line.wants(held.unit)) {
      this.again(held.unit);

      return;
    }

    this.line.moved();
    this.takeNext(this.material);
  }

  private again(unit: Unit): void {
    this.held = {
      phase: 'waiting',
      unit,
      retry: setTimeout(() => this.ask(unit), BUSY_RETRY_MS),
    };
  }

  /** What the backend says of the unit on the card, if it is the unit's: how far it is, or how it ended. */
  private hear(event: BackendEvent): void {
    const held = this.held;

    if (this.closed || held?.phase !== 'asked') {
      return; // nothing of this card's is with the backend: what is said is another's
    }

    const said = saidOf(event, held.unit, held.id);

    if (said === null) {
      return;
    }

    if ('howFar' in said) {
      this.held = { ...held, progress: said.howFar };
      this.line.moved();
    } else {
      this.held = null;
      this.line.settled(held.unit, said.ended);
    }
  }

  /** The backend that has the unit is gone: it will never say how the unit ended. */
  private gone(connected: boolean): void {
    const held = this.held;

    if (!(connected || this.closed) && held?.phase === 'asked') {
      this.held = null;
      this.line.settled(held.unit, { ok: false, error: LOST });
    }
  }
}

/** A refusal as a failure is named: whatever it was, it has a code the renderer knows. */
function failureOf(error: unknown): JobFailure {
  return {
    code: error instanceof PipelineError ? error.code : 'unknown',
    message: error instanceof Error ? error.message : String(error),
  };
}
