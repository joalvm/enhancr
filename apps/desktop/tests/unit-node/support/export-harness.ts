import path from 'node:path';
import type { BackendError, ExportState, WhenDone } from '@contracts';
import { exportStateSchema } from '@contracts';
import { ExportService } from '../../../src/main/services/export';
import {
  type Answer,
  blockEnds,
  closeProcessingHarness,
  createProcessingHarness,
  flush,
  type ProcessingHarness,
} from './processing-harness';

export type ExportHarness = ProcessingHarness & {
  exports: ExportService;
  /** Every export state the service gave out, in order. */
  told: (ExportState | null)[];
  /** What was asked to happen once an export ended and nothing else was running. */
  after: WhenDone[];
};

export async function createExportHarness(
  options: { answer?: Answer; busy?: boolean } = {},
): Promise<ExportHarness> {
  const h = await createProcessingHarness(
    options.answer === undefined ? {} : { answer: options.answer },
  );
  const told: (ExportState | null)[] = [];
  const after: WhenDone[] = [];
  const exports = new ExportService({
    pipeline: h.client,
    processing: h.scheduler,
    projectsFolder: () => h.root,
    outputFolder: () => path.join(h.root, 'outputs'),
    // Every state is held to the contract here, as the renderer's preload would hold it.
    onState: (state) => {
      exportStateSchema.parse(state);
      told.push(state);
    },
    busy: () => options.busy ?? false,
    afterWork: (whenDone) => after.push(whenDone),
  });

  return { ...h, exports, told, after };
}

/** Makes, one by one, every block the backend was asked for until it is asked for the export. */
export async function blocksMade(h: ExportHarness): Promise<void> {
  while (h.exported.length === 0) {
    await blockEnds(h, true);
  }

  await flush();
}

/** The backend says how the export it was asked for has ended. */
export async function exportEnds(
  h: ExportHarness,
  ended: { ok: boolean; output?: { path: string; bytes: number }; error?: BackendError },
): Promise<void> {
  const id = h.exported.at(-1)?.id;

  if (id === undefined) {
    throw new Error('The backend was asked for no export');
  }

  h.backend.emit({ type: 'export.done', exportId: id, ...ended });
  await flush();
}

export async function closeExportHarness(h: ExportHarness): Promise<void> {
  await closeProcessingHarness(h);
}
