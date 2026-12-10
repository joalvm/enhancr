import type {
  BlockWanted,
  ProcessingInventory,
  ProcessingState,
  ProcessingTarget,
} from '@contracts';
import type { PipelineClient } from './pipeline';
import { CardHolder } from './processing-card';
import { found, type Material } from './processing-material';
import { blockKey, remaining, standing, type Tally } from './processing-order';
import { type Ended, type ExportOrder, STOPPED, type Unit } from './processing-unit';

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
 * Keeps the line of what is to be made, and hands it to the card one unit at a time. Blocks
 * already on disk are left alone; the rest are made in the target's order, and an export in the
 * line is asked for once the blocks before it are made. A block that fails stops the making with
 * its reason; while an export is in the line, the line is the export's own.
 */
export class ProcessingScheduler {
  private readonly options: ProcessingOptions;
  private readonly card: CardHolder;
  private tally: Tally = { blocks: [], made: new Set(), queue: [] };
  private material: Material = { steps: [], recipe: '', folder: '' };
  /** The export at the end of the line, behind the blocks it needs. While it is there, the line is its own. */
  private exporting: ExportOrder | null = null;
  private failure: ProcessingState['failure'] = null;
  /** Blocks that ended well while the line was being handed over: the disk may have looked before their manifest landed. */
  private ended: string[] = [];
  /** The hand-over under way: an answer from the disk for one before it is dropped. */
  private setting = 0;
  /** Whether a unit may be started: not while the line is being handed over, nor when none stands. */
  private mayStart = false;
  private snapshot: ProcessingState = standing(this.tally, null, null);

  constructor(options: ProcessingOptions) {
    this.options = options;
    this.card = new CardHolder({
      pipeline: options.pipeline,
      line: {
        mayStart: () => this.mayStart,
        next: () => this.next(),
        wants: (unit) => this.wants(unit),
        moved: () => this.publish(),
        settled: (unit, ended) => this.settle(unit, ended),
      },
    });
  }

  /** Hands over what the project needs made, in order: what is on disk is left alone, the rest is made one by one. */
  async setTarget(target: ProcessingTarget): Promise<ProcessingState> {
    if (this.exporting !== null) {
      throw new Error('A target cannot be set while an export is under way');
    }

    return this.take(target);
  }

  /** Puts an export at the end of the line, behind the blocks it needs: once they are made, the backend is asked for the file. */
  async exportProject(order: ExportOrder): Promise<ProcessingState> {
    if (this.exporting !== null) {
      throw new Error('An export is already in the line');
    }

    const { project } = order.request;

    this.exporting = order; // from now on stopping it is heard, even while the disk is being asked

    try {
      return await this.take({ project: project.id, steps: project.steps, blocks: order.needs });
    } catch (error) {
      this.exporting = null; // it never entered the line: nothing is left to refuse a target over

      throw error;
    }
  }

  /** Takes the target away: nothing more is started. A block already on the card is left to finish. */
  stop(): ProcessingState {
    if (this.exporting !== null) {
      return this.snapshot; // the line is an export's: only stopping the export takes it away
    }

    this.clear();
    this.publish();

    return this.snapshot;
  }

  /**
   * Stops the export in the line, if there is one, and says whether there was. A file the backend
   * is composing is told to stop; the line is free from now on.
   */
  cancelExport(): boolean {
    const { exporting } = this;

    if (exporting === null) {
      return false;
    }

    this.card.takeBack(exporting);
    this.endExport(exporting, STOPPED);

    return true;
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
    this.card.close();
  }

  /** Hands the line over: what is on disk is left alone, the rest is made one by one, and an export in the line is asked for last. */
  private async take(target: ProcessingTarget): Promise<ProcessingState> {
    const setting = this.begin();
    const { material, onDisk } = await found(target, this.options.projectsFolder());

    if (setting !== this.setting) {
      return this.snapshot; // a newer line was asked for meanwhile: only its answer stands
    }

    this.material = material;
    this.tally = { blocks: target.blocks, ...remaining(target, onDisk, this.ended) };
    this.failure = null;
    this.mayStart = true;
    this.publish();
    this.tellExport();
    this.card.takeNext(this.material);

    return this.snapshot;
  }

  /** What comes next in the line: the first block waiting, or the export once they are all made. */
  private next(): Unit | null {
    const block = this.tally.queue[0];

    if (block !== undefined) {
      return { kind: 'block', block };
    }

    return this.exporting === null ? null : { kind: 'export', order: this.exporting };
  }

  /** Whether the line still asks for the unit. An export is asked for while it is held, or not at all. */
  private wants(unit: Unit): boolean {
    return (
      unit.kind === 'export' ||
      this.tally.queue.some((waiting) => blockKey(waiting) === blockKey(unit.block))
    );
  }

  /** Takes care of a unit that ended while the backend had it: a block made moves the line on, one that could not be made stops it, an export is over. */
  private settle(unit: Unit, ended: Ended): void {
    if (unit.kind === 'export') {
      this.endExport(unit.order, ended);

      return;
    }

    const key = blockKey(unit.block);

    this.withdraw(key);

    if (!ended.ok) {
      this.blockFailed(unit.block, ended.error);

      return;
    }

    this.tally.made.add(key);
    this.ended.push(key);
    this.publish();
    this.tellExport();
    this.card.takeNext(this.material);
  }

  /** A block that could not be made leaves the waiting. A failure of the line's own block stops the making. */
  private blockFailed(block: BlockWanted, why: Failure): void {
    const key = blockKey(block);

    if (this.tally.blocks.some((wanted) => blockKey(wanted) === key)) {
      if (this.exporting !== null) {
        this.endExport(this.exporting, { ok: false, error: why }); // it needs every one of its blocks

        return;
      }

      this.failure = { block: { media: block.media, index: block.index }, error: why };
      this.publish(); // what stopped this one would stop the rest

      return;
    }

    console.error(
      `[processing] a block the line no longer asks for could not be made (${why.code}): ${why.message}`,
    );
    this.publish();
    this.card.takeNext(this.material);
  }

  /** The line is being handed over or emptied: nothing more of the one before is started, and a unit only waiting for the card is let go of. */
  private begin(): number {
    this.setting += 1;
    this.mayStart = false;
    this.ended = [];
    this.card.letGo();

    return this.setting;
  }

  /** Empties the line: nothing of it is left to make, and its failure is forgotten. */
  private clear(): void {
    this.begin();
    this.tally = { blocks: [], made: new Set(), queue: [] };
    this.failure = null;
  }

  /** The export is out of the line, however it ended: nothing of its line is left, and its caller hears how. */
  private endExport(exporting: ExportOrder, ended: Ended): void {
    this.exporting = null;
    this.clear();
    this.publish();
    exporting.onEnded(ended);
  }

  /** Takes the block out of the waiting: it is made, or it will not be made. */
  private withdraw(key: string): void {
    this.tally.queue = this.tally.queue.filter((block) => blockKey(block) !== key);
  }

  private publish(): void {
    this.snapshot = standing(this.tally, this.card.making(), this.failure);
    this.options.onState(this.snapshot);
  }

  /** The export in the line hears how many of the blocks it needs are made. */
  private tellExport(): void {
    this.exporting?.onProgress(this.snapshot.done, this.tally.blocks.length);
  }
}
