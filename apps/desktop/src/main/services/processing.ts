import type {
  BackendEvent,
  BlockWanted,
  ProcessingInventory,
  ProcessingState,
  ProcessingTarget,
} from '@contracts';
import type { PipelineClient } from './pipeline';
import { PipelineError } from './pipeline-error';
import { found, type Material, requestOf } from './processing-material';
import { blockKey, remaining, standing, type Tally } from './processing-order';

/** How long to wait before asking again for a block the backend could not take: it has other work on the card. */
export const BUSY_RETRY_MS = 2000;

type ProcessingOptions = {
  pipeline: PipelineClient;
  /** Where the projects live right now: asked each time, so a change of settings counts at once. */
  projectsFolder: () => string;
  /** Hears the state each time it changes. */
  onState: (state: ProcessingState) => void;
};

/** A failure as the state names it: by code, so that the renderer says it in its own words. */
type Failure = NonNullable<ProcessingState['failure']>['error'];

/**
 * The unit the scheduler holds. One only waiting for the card can be let go of; once the backend
 * has the request it is left to finish — nothing interrupts it. What the backend says of it counts
 * from the request, not from the answer: the two may arrive together.
 */
type Held =
  | { phase: 'asked'; block: BlockWanted; id: string; progress: number }
  | { phase: 'waiting'; block: BlockWanted; retry: NodeJS.Timeout };

/** How the backend that went away while it had a block is said to have failed it. */
const LOST: Failure = {
  code: 'disconnected',
  message: 'The backend disconnected while the block was being made',
};

/**
 * Makes the blocks a project needs, one at a time. Those already on disk are left alone; the rest
 * are asked of the backend in the target's order. A card taken by other work is asked for again
 * until it is free — the backend says `busy`, and nothing names when it stops being so — and a
 * block that fails stops the making with its reason.
 */
export class ProcessingScheduler {
  private readonly options: ProcessingOptions;
  private tally: Tally = { blocks: [], made: new Set(), queue: [] };
  private material: Material = { steps: [], recipe: '', folder: '' };
  private held: Held | null = null;
  private failure: ProcessingState['failure'] = null;
  /** Blocks that ended well while the target was being set: the disk may have looked before their manifest landed. */
  private ended: string[] = [];
  /** The target being set: an answer from the disk for one before it is dropped. */
  private setting = 0;
  /** Whether a block may be started: not while a target is on its way, nor when none stands. */
  private mayStart = false;
  private disposed = false;
  private snapshot: ProcessingState = standing(this.tally, null, null);

  constructor(options: ProcessingOptions) {
    this.options = options;
    options.pipeline.on('event', (event) => this.onEvent(event));
    options.pipeline.on('status', (connected) => this.onStatus(connected));
  }

  /** Hands over what the project needs made, in order: what is on disk is left alone, the rest is made one by one. */
  async setTarget(target: ProcessingTarget): Promise<ProcessingState> {
    const setting = this.begin();
    const { material, onDisk } = await found(target, this.options.projectsFolder());

    if (setting !== this.setting) {
      return this.snapshot; // a newer target was asked for meanwhile: only its answer stands
    }

    this.material = material;
    this.tally = { blocks: target.blocks, ...remaining(target, onDisk, this.ended) };
    this.failure = null;
    this.mayStart = true;
    this.publish();
    this.pump();

    return this.snapshot;
  }

  /** Takes the target away: nothing more is started. A block already on the card is left to finish. */
  stop(): ProcessingState {
    this.begin();
    this.tally = { blocks: [], made: new Set(), queue: [] };
    this.failure = null;
    this.publish();

    return this.snapshot;
  }

  /** For each block of the target, in its order: whether it is already on disk. Nothing is asked of the backend. */
  async inventory(target: ProcessingTarget): Promise<ProcessingInventory> {
    return (await found(target, this.options.projectsFolder())).onDisk;
  }

  state(): ProcessingState {
    return this.snapshot;
  }

  /** The app is going away: nothing is asked again, and nothing that arrives late counts. */
  dispose(): void {
    this.begin();
    this.disposed = true;
  }

  /** Asks for the first block waiting, if nothing is held: the backend is asked for one block at a time. */
  private pump(): void {
    const next = this.tally.queue[0];

    if (!this.mayStart || this.disposed || this.held !== null || next === undefined) {
      return;
    }

    this.ask(next);
    this.publish();
  }

  private ask(block: BlockWanted): void {
    const id = crypto.randomUUID();

    this.held = { phase: 'asked', block, id, progress: 0 };

    // Only a refusal needs hearing here: how the block goes is said in events, which may come first.
    void this.options.pipeline
      .call('blocks.process', { block: requestOf(block, id, this.material) })
      .then(
        () => undefined,
        (error: unknown) => this.refused(id, error),
      );
  }

  private refused(id: string, error: unknown): void {
    const held = this.held;

    if (this.disposed || held?.phase !== 'asked' || held.id !== id) {
      return; // one that already ended, or another target's
    }

    const why = failureOf(error);

    if (why.code !== 'busy' && why.code !== 'disconnected') {
      this.fail(held.block, why);

      return;
    }

    // Only what the target still asks for waits for the card — and while another target is on its
    // way, not even that: the target that lands decides what is asked next.
    this.held = null;

    if (
      this.mayStart &&
      this.tally.queue.some((waiting) => blockKey(waiting) === blockKey(held.block))
    ) {
      this.again(held.block);

      return;
    }

    this.publish();
    this.pump();
  }

  private again(block: BlockWanted): void {
    this.held = {
      phase: 'waiting',
      block,
      retry: setTimeout(() => this.ask(block), BUSY_RETRY_MS),
    };
  }

  /** A block that could not be made leaves the waiting. A failure of the target's own block stops the making. */
  private fail(block: BlockWanted, why: Failure): void {
    const key = blockKey(block);

    this.withdraw(key);
    this.held = null;

    if (this.tally.blocks.some((wanted) => blockKey(wanted) === key)) {
      this.failure = { block: { media: block.media, index: block.index }, error: why };
      this.publish(); // what stopped this one would stop the rest

      return;
    }

    console.error(
      `[processing] a block the target no longer asks for could not be made (${why.code}): ${why.message}`,
    );
    this.publish();
    this.pump();
  }

  private onEvent(event: BackendEvent): void {
    const held = this.held;

    if (this.disposed || held?.phase !== 'asked') {
      return; // nothing of this scheduler's is with the backend: what is said of blocks is another's
    }

    if (event.type === 'block.progress' && event.blockId === held.id) {
      this.held = { ...held, progress: progressOf(event) };
      this.publish();
    } else if (event.type === 'block.done' && event.blockId === held.id) {
      this.onDone(held.block, event);
    }
  }

  private onDone(block: BlockWanted, event: Extract<BackendEvent, { type: 'block.done' }>): void {
    if (!event.ok) {
      this.fail(block, {
        code: event.error?.code ?? 'unknown',
        message: event.error?.message ?? 'The block failed',
      });

      return;
    }

    const key = blockKey(block);

    this.tally.made.add(key);
    this.ended.push(key);
    this.withdraw(key);
    this.held = null;
    this.publish();
    this.pump();
  }

  /** The backend that has a block is gone: it will never say how the block ended. */
  private onStatus(connected: boolean): void {
    const held = this.held;

    if (!(connected || this.disposed) && held?.phase === 'asked') {
      this.fail(held.block, LOST);
    }
  }

  /** Another target is on its way: nothing more of the one before it is started, and a block only waiting for the card is let go of. */
  private begin(): number {
    this.setting += 1;
    this.mayStart = false;
    this.ended = [];
    const held = this.held;

    if (held?.phase === 'waiting') {
      clearTimeout(held.retry);
      this.held = null;
    }

    return this.setting;
  }

  /** Takes the block out of the waiting: it is made, or it will not be made. */
  private withdraw(key: string): void {
    this.tally.queue = this.tally.queue.filter((block) => blockKey(block) !== key);
  }

  private publish(): void {
    const held = this.held;

    this.snapshot = standing(
      this.tally,
      held === null || held.phase === 'waiting' ? null : held,
      this.failure,
    );
    this.options.onState(this.snapshot);
  }
}

/** A refusal as the state names a failure: whatever it was, it has a code the renderer knows. */
function failureOf(error: unknown): Failure {
  return {
    code: error instanceof PipelineError ? error.code : 'unknown',
    message: error instanceof Error ? error.message : String(error),
  };
}

/** How far a block is, as the backend counts it; nothing is claimed of a count of no frames. */
function progressOf(event: Extract<BackendEvent, { type: 'block.progress' }>): number {
  return event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0;
}
