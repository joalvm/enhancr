import type {
  BackendEvent,
  BlockWanted,
  ExportState,
  ExportStatus,
  Project,
  WhenDone,
} from '@contracts';
import type { PipelineClient } from './pipeline';
import type { ProcessingScheduler } from './processing';
import { foldersOf, materialOf } from './processing-material';
import { blocksOf } from './processing-order';
import { type Ended, type ExportOrder, howFar, STOPPED } from './processing-unit';

type ExportOptions = {
  pipeline: PipelineClient;
  /** The line that makes the blocks the export needs, and then asks the backend for the file. */
  processing: ProcessingScheduler;
  /** Where the projects live right now: the material made of them is under it. */
  projectsFolder: () => string;
  /** Where finished videos go when a project names no folder of its own. */
  outputFolder: () => string;
  /** Hears how the export stands each time it changes. */
  onState: (state: ExportState | null) => void;
  /** Whether other work is on the go: what was asked for the end waits for it. */
  busy: () => boolean;
  /** What the user asked to happen once the export ended and nothing else is running. */
  afterWork: (whenDone: WhenDone) => void;
};

/** The ways an export is over. */
const OVER: readonly ExportStatus[] = ['done', 'failed', 'cancelled'];

/** Exports a project as one file — one at a time — and tells the renderer how it goes. */
export class ExportService {
  private readonly options: ExportOptions;
  private snapshot: ExportState | null = null;

  constructor(options: ExportOptions) {
    this.options = options;
    options.pipeline.on('event', (event) => this.onEvent(event));
  }

  /** Exports the project as it stands: the blocks it needs are made first, then the backend is asked for the file. */
  async start(project: Project): Promise<ExportState> {
    if (this.underWay()) {
      throw new Error('An export is already under way');
    }

    const needs = project.steps.length > 0 ? blocksOf(project) : [];

    this.snapshot = {
      id: crypto.randomUUID(),
      status: 'blocks',
      stage: null,
      blocksDone: 0,
      blocksTotal: needs.length,
      progress: 0,
      output: null,
      error: null,
      whenDone: 'nothing',
    };
    this.publish();

    const order = await this.orderOf(project, needs);

    if (!this.underWay()) {
      return this.snapshot; // it was stopped before it reached the line
    }

    try {
      await this.options.processing.exportProject(order);
    } catch (error: unknown) {
      this.end({ ok: false, error: { code: 'unknown', message: messageOf(error) } });

      throw error;
    }

    return this.current;
  }

  /** Stops the export under way, if there is one; a file the backend was composing is thrown away. */
  cancel(): ExportState | null {
    if (!this.options.processing.cancelExport() && this.underWay()) {
      this.end(STOPPED); // it had not reached the line yet
    }

    return this.snapshot;
  }

  /** What the computer does once the export ends and nothing else is running. Refused when nothing is being exported. */
  setWhenDone(whenDone: WhenDone): ExportState {
    if (!this.underWay()) {
      throw new Error('Nothing is being exported');
    }

    this.snapshot = { ...this.current, whenDone };
    this.publish();

    return this.current;
  }

  state(): ExportState | null {
    return this.snapshot;
  }

  /** The state of an export that has been started: from then on there is always one. */
  private get current(): ExportState {
    if (this.snapshot === null) {
      throw new Error('No export was ever started');
    }

    return this.snapshot;
  }

  private underWay(): boolean {
    return this.snapshot !== null && !OVER.includes(this.snapshot.status);
  }

  /** What the line is asked for: the export as the backend takes it, the blocks it needs first, and who hears how it goes. */
  private async orderOf(project: Project, needs: BlockWanted[]): Promise<ExportOrder> {
    const { outputFolder, projectsFolder } = this.options;
    const material = await materialOf(
      { project: project.id, steps: project.steps, blocks: needs },
      projectsFolder(),
    );

    return {
      request: {
        id: this.current.id,
        project: inFolder(project, outputFolder()),
        processed: foldersOf(needs, material),
      },
      needs,
      onProgress: (blocksDone, blocksTotal) => this.stood(blocksDone, blocksTotal),
      onEnded: (ended) => this.end(ended),
    };
  }

  /** The blocks it needs moved on. From the moment they are all made, the export is the backend's. */
  private stood(blocksDone: number, blocksTotal: number): void {
    this.snapshot = {
      ...this.current,
      status: blocksDone === blocksTotal ? 'composing' : 'blocks',
      blocksDone,
      blocksTotal,
    };
    this.publish();
  }

  /** How the backend says the composing goes: its stage, and how far the file is. */
  private onEvent(event: BackendEvent): void {
    const { snapshot } = this;

    if (snapshot === null || snapshot.status !== 'composing') {
      return; // nothing is being composed that is this export's
    }

    if (event.type === 'export.stage' && event.exportId === snapshot.id) {
      this.snapshot = { ...snapshot, stage: event.stage };
    } else if (event.type === 'export.progress' && event.exportId === snapshot.id) {
      this.snapshot = { ...snapshot, progress: howFar(event) };
    } else {
      return;
    }

    this.publish();
  }

  /** The export is over, however it ended: it is told, and what was asked for the end happens if nothing else runs. */
  private end(ended: Ended): void {
    const before = this.current;
    const stopped = !ended.ok && ended.error.code === 'cancelled';

    this.snapshot = {
      ...before,
      status: statusOf(ended),
      stage: null,
      progress: ended.ok ? 1 : before.progress,
      output: ended.ok ? ended.output : null,
      error: ended.ok ? null : ended.error,
      whenDone: 'nothing',
    };
    this.publish();

    if (before.whenDone !== 'nothing' && !stopped && !this.options.busy()) {
      this.options.afterWork(before.whenDone);
    }
  }

  private publish(): void {
    this.options.onState(this.snapshot);
  }
}

/** The status an ending leaves the export in. */
function statusOf(ended: Ended): ExportStatus {
  if (ended.ok) {
    return 'done';
  }

  return ended.error.code === 'cancelled' ? 'cancelled' : 'failed';
}

/** The project as the backend takes it: its output names a folder — its own, or the app's. */
function inFolder(project: Project, folder: string): Project {
  return {
    ...project,
    output: { ...project.output, directory: project.output.directory ?? folder },
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
