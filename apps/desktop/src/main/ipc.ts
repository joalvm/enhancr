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
import { type IpcDeps, outputDir } from './ipc-deps';
import { runExportCommand } from './ipc-export';
import { runJobCommand, runQueueCommand } from './ipc-jobs';
import { runProcessingCommand } from './ipc-processing';
import { runProjectCommand } from './ipc-projects';
import { applyWindowAppearance } from './window/appearance';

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
  if (command.type.startsWith('jobs:')) {
    return runJobCommand(command, deps);
  }

  if (command.type.startsWith('project:')) {
    return runProjectCommand(command, deps);
  }

  if (command.type.startsWith('processing:')) {
    return runProcessingCommand(command, deps);
  }

  if (command.type.startsWith('export:')) {
    return runExportCommand(command, deps);
  }

  if (command.type.startsWith('queue:') || command.type.startsWith('preview:')) {
    return runQueueCommand(command, deps);
  }

  if (command.type.startsWith('window:')) {
    return runWindowCommand(command, event);
  }

  return runGeneralCommand(command, event, deps);
}

function runWindowCommand(command: IpcCommand, event: IpcMainInvokeEvent): unknown {
  const window = windowOf(event);

  if (command.type === 'window:minimize') {
    window?.minimize();
    return null;
  }

  if (command.type === 'window:close') {
    window?.close();
    return null;
  }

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

async function runGeneralCommand(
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
    case 'app:setAppearance':
      applyWindowAppearance(windowOf(event), command.theme);
      return null;
    case 'settings:get':
      return deps.settings.get();
    case 'settings:set':
      return deps.settings.set(command.settings);
    case 'models:list':
      return deps.pipeline.call('models.list');
    case 'models:buildEngine':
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
    default:
      throw new Error(`Unhandled command: ${command.type}`);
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

function modelsDir(deps: IpcDeps): string {
  return path.join(deps.runtime.home ?? '', 'models');
}
