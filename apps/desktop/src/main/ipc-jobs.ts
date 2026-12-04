import { promises as fs } from 'node:fs';
import type { IpcCommand } from '@contracts';
import { type IpcDeps, outputDir } from './ipc-deps';

/** The commands about jobs: create them, act on one, or put them in order. */
export async function runJobCommand(command: IpcCommand, deps: IpcDeps): Promise<unknown> {
  switch (command.type) {
    case 'jobs:list':
      return deps.jobs.list();
    case 'jobs:create':
      // `directory: null` means "the app's output folder" — resolved here, at the one
      // seam every job crosses, never next to the source.
      return deps.jobs.create(
        {
          ...command.spec,
          output: {
            ...command.spec.output,
            directory: command.spec.output.directory ?? outputDir(deps),
          },
        },
        command.start,
      );
    case 'jobs:cancel':
      deps.jobs.cancel(command.id);
      return null;
    case 'jobs:remove':
      deps.jobs.remove(command.id);
      return null;
    case 'jobs:retry':
      return retryJob(command.id, command.tiled, deps);
    case 'jobs:reveal':
      return revealJob(command.id, deps);
    case 'jobs:open':
      return openJob(command.id, deps);
    case 'jobs:reorder':
      deps.jobs.reorder(command.ids);
      return null;
    case 'jobs:clearFinished':
      deps.jobs.clearFinished();
      return null;
    default:
      throw new Error(`Unhandled job command: ${command.type}`);
  }
}

/** The commands about the queue as a whole, and the preview that borrows its GPU. */
export function runQueueCommand(command: IpcCommand, deps: IpcDeps): unknown {
  switch (command.type) {
    case 'queue:getState':
      return deps.jobs.state();
    case 'queue:setPaused':
      deps.jobs.setPaused(command.paused);
      return deps.jobs.state();
    case 'queue:setWhenDone':
      deps.jobs.setWhenDone(command.whenDone);
      return deps.jobs.state();
    case 'preview:start':
      return deps.previews.start(command.spec, command.range);
    case 'preview:cancel':
      deps.previews.cancel();
      return null;
    default:
      throw new Error(`Unhandled queue command: ${command.type}`);
  }
}

function retryJob(id: string, tiled: boolean, deps: IpcDeps): unknown {
  const state = deps.jobs.retry(id, tiled);

  if (state === undefined) {
    throw new Error('Only a failed or cancelled job can be retried');
  }

  return state;
}

function openJob(id: string, deps: IpcDeps): Promise<string> {
  // Only a file the job itself reported writing is ever opened.
  const file = deps.jobs.get(id)?.outputPath ?? null;

  if (file === null) {
    throw new Error('That job has no finished video to open');
  }

  return deps.openPath(file);
}

async function revealJob(id: string, deps: IpcDeps): Promise<string> {
  // The folder comes from what the job was created with, never from the renderer.
  const job = deps.jobs.list().find((entry) => entry.spec.id === id);

  if (job === undefined) {
    throw new Error('There is no job with that id');
  }

  const folder = job.spec.output.directory ?? outputDir(deps);

  await fs.mkdir(folder, { recursive: true });

  return deps.openPath(folder);
}
