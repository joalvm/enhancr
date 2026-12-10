import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type BackendError,
  type BackendRequest,
  type BlockRequest,
  type BlockWanted,
  blockRequestSchema,
  type ExportRequest,
  exportRequestSchema,
  type JobStep,
  type ProcessingState,
  type ProcessingTarget,
  type Project,
  processingStateSchema,
  recipeId,
} from '@contracts';
import { PipelineClient } from '../../../src/main/services/pipeline';
import { ProcessingScheduler } from '../../../src/main/services/processing';
import type { Ended, ExportOrder } from '../../../src/main/services/processing-unit';
import { acknowledge, ScriptedBackend } from './scripted-backend';

export const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
export const MEDIA = '11111111-2222-4333-8444-555555555555';
/** The id of the export every test asks for: the backend speaks of it by this. */
export const EXPORT = '77777777-7777-4777-8777-777777777777';
const STEPS: JobStep[] = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    kind: 'upscale',
    model: 'm',
    tiling: false,
    numStreams: 4,
  },
];

/** How the scripted backend answers what it is asked. */
export type Answer = (request: BackendRequest, backend: ScriptedBackend) => void;

/** The backend takes the block: it is on the card from now on. */
export const accepted: Answer = (request, backend) => acknowledge(backend, request);

/** The backend has other work on the card, the way the real one says it. */
export const busy: Answer = (request, backend) => {
  backend.reply({
    id: request.id,
    ok: false,
    error: { code: 'busy', message: 'The GPU is busy with other work — it finishes first' },
  });
};

/** A block of the one medium every test works with: 240 frames at 24 fps. */
export function wanted(index: number): BlockWanted {
  return {
    media: MEDIA,
    source: 'C:/videos/clip.mp4',
    frameCount: 240,
    fpsNum: 24,
    fpsDen: 1,
    index,
  };
}

/** A target of that project and that chain, asking for the given blocks in that order. */
export function targetOf(indices: readonly number[]): ProcessingTarget {
  return { project: PROJECT, steps: STEPS, blocks: indices.map(wanted) };
}

/** Puts on disk the manifests that say blocks of the medium, made by the target's chain, are done. */
export async function putOnDisk(
  target: ProcessingTarget,
  root: string,
  indices: readonly number[],
): Promise<string> {
  const folder = path.join(root, PROJECT, 'processed', MEDIA, await recipeId(target.steps));

  await fs.mkdir(folder, { recursive: true });

  for (const index of indices) {
    await fs.writeFile(path.join(folder, `block-${String(index)}.json`), '{}', 'utf-8');
  }

  return folder;
}

/** The project every test exports: the one medium, whole or in stretches, improved by the one chain. */
export function projectOf(stretches: readonly (readonly [number, number])[] = [[0, 240]]): Project {
  const canvas = { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 };

  return {
    id: PROJECT,
    media: [
      { id: MEDIA, path: 'C:/videos/clip.mp4', name: 'clip.mp4', ...canvas, frameCount: 240 },
    ],
    canvas,
    tracks: [
      {
        kind: 'video',
        clips: stretches.map(([sourceStart, sourceEnd], at) => ({
          id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(at).padStart(12, '0')}`,
          mediaId: MEDIA,
          sourceStart,
          sourceEnd,
          framing: { zoom: 1, x: 0, y: 0 },
        })),
      },
    ],
    steps: STEPS,
    output: {
      directory: null,
      container: 'mkv',
      videoCodec: 'auto',
      quality: 18,
      hardwareEncoder: true,
    },
    createdAt: 1,
    updatedAt: 1,
  };
}

/** What an export order hears, kept as it comes. */
export type Heard = {
  /** How many of its blocks were made, out of how many, each time it was told. */
  progress: [number, number][];
  /** How it ended, each time it was told. */
  ended: Ended[];
};

/** An export of the project that needs the given blocks, and what it hears. */
export function orderOf(indices: readonly number[]): { order: ExportOrder; heard: Heard } {
  const heard: Heard = { progress: [], ended: [] };

  return {
    heard,
    order: {
      request: {
        id: EXPORT,
        project: projectOf(),
        processed: { [MEDIA]: `C:/projects/${PROJECT}/processed/${MEDIA}/recipe` },
      },
      needs: indices.map(wanted),
      onProgress: (done, total) => heard.progress.push([done, total]),
      onEnded: (ended) => heard.ended.push(ended),
    },
  };
}

export type ProcessingHarness = {
  /** The projects folder: every project's material lives under it. */
  root: string;
  backend: ScriptedBackend;
  client: PipelineClient;
  scheduler: ProcessingScheduler;
  /** Every state the scheduler gave out, in order. */
  states: ProcessingState[];
  /** Every block the backend was asked for, in order. */
  asked: BlockRequest[];
  /** Every export the backend was asked for, in order. */
  exported: ExportRequest[];
};

export async function createProcessingHarness(
  options: { answer?: Answer; announce?: boolean } = {},
): Promise<ProcessingHarness> {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'enhancr-processing-'));
  const states: ProcessingState[] = [];
  const asked: BlockRequest[] = [];
  const exported: ExportRequest[] = [];
  const answer = options.answer ?? accepted;
  const backend = new ScriptedBackend({
    announce: options.announce ?? true,
    onRequest: (request, scripted) => {
      if (request.cmd === 'blocks.process') {
        asked.push(blockRequestSchema.parse(request.payload.block));
      } else if (request.cmd === 'export.run') {
        exported.push(exportRequestSchema.parse(request.payload.export));
      }

      answer(request, scripted);
    },
  });
  const client = clientOf(backend);
  const scheduler = new ProcessingScheduler({
    pipeline: client,
    projectsFolder: () => root,
    // Every state is held to the contract here, as the renderer's preload would hold it.
    onState: (state) => {
      processingStateSchema.parse(state);
      states.push(state);
    },
  });

  client.start();
  await flush();

  return { root, backend, client, scheduler, states, asked, exported };
}

/** A client speaking to the scripted backend over the same pipes it would a real one. */
export function clientOf(backend: ScriptedBackend): PipelineClient {
  return new PipelineClient(
    { pythonEnv: null, backendModule: 'pipeline', home: null },
    {},
    () => backend,
  );
}

/** The backend says how the block it was asked for last has ended. */
export async function blockEnds(
  h: ProcessingHarness,
  ok: boolean,
  error?: BackendError,
): Promise<void> {
  const id = h.asked.at(-1)?.id;

  if (id === undefined) {
    throw new Error('The backend was asked for no block');
  }

  h.backend.emit(
    error === undefined
      ? { type: 'block.done', blockId: id, ok }
      : { type: 'block.done', blockId: id, ok, error },
  );
  await flush();
}

/** Let every promise already in flight land (stream events, request promises, disk reads). */
export function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

export async function closeProcessingHarness(h: ProcessingHarness): Promise<void> {
  h.scheduler.dispose();
  h.client.stop();
  await flush();
  await fs.rm(h.root, { recursive: true, force: true, maxRetries: 5 });
}
