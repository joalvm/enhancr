import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type BackendRequest,
  type BlockRequest,
  type BlockWanted,
  blockRequestSchema,
  type JobStep,
  type ProcessingState,
  type ProcessingTarget,
  processingStateSchema,
  recipeId,
} from '@contracts';
import { PipelineClient } from '../../../src/main/services/pipeline';
import { ProcessingScheduler } from '../../../src/main/services/processing';
import { acknowledge, ScriptedBackend } from './scripted-backend';

const PROJECT = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
export const MEDIA = '11111111-2222-4333-8444-555555555555';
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
};

export async function createProcessingHarness(
  options: { answer?: Answer; announce?: boolean } = {},
): Promise<ProcessingHarness> {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'enhancr-processing-'));
  const states: ProcessingState[] = [];
  const asked: BlockRequest[] = [];
  const answer = options.answer ?? accepted;
  const backend = new ScriptedBackend({
    announce: options.announce ?? true,
    onRequest: (request, scripted) => {
      if (request.cmd === 'blocks.process') {
        asked.push(blockRequestSchema.parse(request.payload.block));
      }

      answer(request, scripted);
    },
  });
  const client = new PipelineClient(
    { pythonEnv: null, backendModule: 'pipeline', home: null },
    {},
    () => backend,
  );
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

  return { root, backend, client, scheduler, states, asked };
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
