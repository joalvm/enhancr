import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  type AppState,
  appStateSchema,
  type IpcCommand,
  type IpcResult,
  ipcCommandSchema,
} from '@contracts';
import { BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain } from 'electron';
import type { JobStore } from './services/jobs';
import type { PipelineClient } from './services/pipeline';
import type { RuntimePaths } from './services/runtime-paths';
import { defaultOutputDir, type SettingsStore } from './services/settings';

export type IpcDeps = {
  settings: SettingsStore;
  jobs: JobStore;
  pipeline: PipelineClient;
  runtime: RuntimePaths;
  /** Opens a folder in the system's file manager. */
  openPath: (folder: string) => Promise<string>;
  documents: string;
};

const VIDEO_FILTER = {
  name: 'Video',
  extensions: ['mkv', 'mp4', 'mov', 'webm', 'avi', 'ts', 'm2ts', 'flv', 'wmv', 'gif'],
};

/**
 * One handle for the contract's commands, validated at the seam.
 * The renderer can send any `IpcCommand`; nothing else crosses this line.
 */
export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle('command', async (event, raw: unknown): Promise<IpcResult> => {
    const parsed = ipcCommandSchema.safeParse(raw);

    if (!parsed.success) {
      return { ok: false, error: `Invalid command: ${parsed.error.message}` };
    }

    try {
      return { ok: true, data: await run(parsed.data, event, deps) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}

async function run(
  command: IpcCommand,
  event: IpcMainInvokeEvent,
  deps: IpcDeps,
): Promise<unknown> {
  switch (command.type) {
    case 'system:getInfo':
      return deps.pipeline.call('system.info');
    case 'app:getState':
      return appStateSchema.parse({
        connected: deps.pipeline.connected,
        maximized: windowOf(event)?.isMaximized() ?? false,
      }) satisfies AppState;
    case 'jobs:list':
      return deps.jobs.list();
    case 'jobs:create':
      // `directory: null` means "the app's output folder" — resolved here, at the one
      // seam every job crosses, never next to the source.
      return deps.jobs.create({
        ...command.spec,
        output: {
          ...command.spec.output,
          directory: command.spec.output.directory ?? outputDir(deps),
        },
      });
    case 'jobs:cancel':
      deps.jobs.cancel(command.id);
      return null;
    case 'jobs:remove':
      deps.jobs.remove(command.id);
      return null;
    case 'jobs:retry': {
      const state = deps.jobs.retry(command.id);

      if (state === undefined) {
        throw new Error('Only a failed or cancelled job can be retried');
      }

      return state;
    }
    case 'jobs:reveal': {
      // The folder comes from what the job was created with, never from the renderer.
      const job = deps.jobs.list().find((entry) => entry.spec.id === command.id);

      if (job === undefined) {
        throw new Error('There is no job with that id');
      }

      const folder = job.spec.output.directory ?? outputDir(deps);

      await fs.mkdir(folder, { recursive: true });

      return deps.openPath(folder);
    }
    case 'settings:get':
      return deps.settings.get();
    case 'settings:set':
      return deps.settings.set(command.settings);
    case 'models:list':
      return deps.pipeline.call('models.list');
    case 'models:buildEngine':
      // Engine compilation is GPU-specific and slow: the backend answers once
      // the engine exists, however long that takes.
      return deps.pipeline.call('engine.build', { modelId: command.id });
    case 'files:pickVideo':
      return (await pick(event, { properties: ['openFile'], filters: [VIDEO_FILTER] }))[0] ?? null;
    case 'files:pickDirectory':
      return (await pick(event, { properties: ['openDirectory', 'createDirectory'] }))[0] ?? null;
    case 'shell:openFolder': {
      const folder = command.folder === 'outputs' ? outputDir(deps) : modelsDir(deps);
      await fs.mkdir(folder, { recursive: true });

      return deps.openPath(folder);
    }
    case 'media:probe':
      return deps.pipeline.call('media.probe', { path: command.path });
    case 'window:minimize':
      windowOf(event)?.minimize();
      return null;
    case 'window:maximizeToggle': {
      const window = windowOf(event);

      if (window === null) {
        return null;
      }

      if (window.isMaximized()) {
        window.unmaximize();

        return false;
      }

      window.maximize();

      return true;
    }
    case 'window:close':
      windowOf(event)?.close();
      return null;
  }
}

async function pick(
  event: IpcMainInvokeEvent,
  options: Electron.OpenDialogOptions,
): Promise<string[]> {
  const window = windowOf(event);

  if (window === null) {
    return [];
  }

  return (await dialog.showOpenDialog(window, options)).filePaths;
}

function windowOf(event: IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

function outputDir(deps: IpcDeps): string {
  return deps.settings.get().paths.outputDir ?? defaultOutputDir(deps.documents);
}

function modelsDir(deps: IpcDeps): string {
  return path.join(deps.runtime.home ?? '', 'models');
}
