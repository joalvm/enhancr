import type { BackendEvent, BlockWanted, ExportRequest, JobFailure, WrittenFile } from '@contracts';
import { type Material, requestOf } from './processing-material';

/**
 * What the scheduler holds a place in the line for: a block to make, or an export to ask for once
 * the blocks before it are made.
 */
export type Unit = { kind: 'block'; block: BlockWanted } | { kind: 'export'; order: ExportOrder };

/**
 * An export the line is asked to make: what the backend will be given, what has to be on disk
 * before it, and who hears how it goes.
 */
export type ExportOrder = {
  /** What the backend is asked for once the blocks are made, as it was given. */
  request: ExportRequest;
  /** The blocks that have to be on disk first; the line makes them ahead of the export. */
  needs: BlockWanted[];
  /** Hears how many of them are made, out of how many: when the export enters the line, and each time one more is. */
  onProgress: (blocksDone: number, blocksTotal: number) => void;
  /** Hears how the export ended — exactly once, whatever way it did. */
  onEnded: (ended: Ended) => void;
};

/** How a unit ended, whoever says it: with the file it wrote, or with why there is none. */
export type Ended = { ok: true; output: WrittenFile | null } | { ok: false; error: JobFailure };

/** How an export stopped before the backend said how it ended is said to have ended. */
export const STOPPED: Ended = {
  ok: false,
  error: { code: 'cancelled', message: 'The export was stopped' },
};

/** What is asked of the backend for a unit: the command, and what it is given. */
export type Asking = { cmd: 'blocks.process' | 'export.run'; payload: Record<string, unknown> };

/** What the backend says of a unit it has: how far it is, or how it ended. */
export type Said = { howFar: number } | { ended: Ended };

/** The id the backend will speak of a unit by: an export brings its own, a block gets a new one each time it is asked. */
export function idOf(unit: Unit): string {
  return unit.kind === 'export' ? unit.order.request.id : crypto.randomUUID();
}

/** What is asked of the backend for a unit, under the id it will speak of it by. */
export function askingOf(unit: Unit, id: string, material: Material): Asking {
  return unit.kind === 'block'
    ? { cmd: 'blocks.process', payload: { block: requestOf(unit.block, id, material) } }
    : { cmd: 'export.run', payload: { export: unit.order.request } };
}

/**
 * What an event says of the unit the backend speaks of by `id`, if it is theirs. Both kinds are
 * spoken of by id, each under its own name, and say the same things: how far they are, how they ended.
 */
export function saidOf(event: BackendEvent, unit: Unit, id: string): Said | null {
  if (unit.kind === 'block') {
    return 'blockId' in event && event.blockId === id ? inWords(event) : null;
  }

  return 'exportId' in event && event.exportId === id ? inWords(event) : null;
}

/** How far a progress event says the work is, as the backend counts it; nothing is claimed of a count of no frames. */
export function howFar(
  event: Extract<BackendEvent, { type: 'block.progress' | 'export.progress' }>,
): number {
  return event.totalFrames > 0 ? Math.min(1, event.frame / event.totalFrames) : 0;
}

/** How an ending says the unit ended. A failure names why; one that does not is said not to have. */
function endedOf(event: Extract<BackendEvent, { type: 'block.done' | 'export.done' }>): Ended {
  if (event.ok) {
    return { ok: true, output: 'output' in event ? (event.output ?? null) : null };
  }

  return {
    ok: false,
    error: {
      code: event.error?.code ?? 'unknown',
      message: event.error?.message ?? 'The backend said it failed without saying why',
    },
  };
}

function inWords(
  event: Extract<BackendEvent, { blockId: string } | { exportId: string }>,
): Said | null {
  switch (event.type) {
    case 'block.progress':
    case 'export.progress':
      return { howFar: howFar(event) };
    case 'block.done':
    case 'export.done':
      return { ended: endedOf(event) };
    default:
      return null; // a stage or a log line says neither
  }
}
