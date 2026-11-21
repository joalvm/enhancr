import { type IpcResult, ipcCommandSchema } from '@contracts';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import type { JobStore } from './services/jobs';
import type { PipelineClient } from './services/pipeline';
import type { SettingsStore } from './services/settings';

type IpcDeps = {
  settings: SettingsStore;
  jobs: JobStore;
  pipeline: PipelineClient;
};

/**
 * One handle per contract command, validated at the seam.
 * The renderer can send any `IpcCommand`; nothing else crosses this line.
 */
export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle('command', async (event, raw: unknown): Promise<IpcResult> => {
    const parsed = ipcCommandSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: `Invalid command: ${parsed.error.message}` };
    }
    const command = parsed.data;

    try {
      switch (command.type) {
        case 'system:getInfo': {
          const data = await deps.pipeline.call('system.info');
          return { ok: true, data };
        }
        case 'jobs:list':
          return { ok: true, data: deps.jobs.list() };
        case 'jobs:create': {
          const state = deps.jobs.create(command.spec);
          return { ok: true, data: state };
        }
        case 'jobs:cancel':
          deps.jobs.cancel(command.id);
          return { ok: true, data: null };
        case 'jobs:remove':
          deps.jobs.remove(command.id);
          return { ok: true, data: null };
        case 'jobs:retry': {
          const state = deps.jobs.retry(command.id);
          return state ? { ok: true, data: state } : { ok: false, error: 'Job not retryable' };
        }
        case 'settings:get':
          return { ok: true, data: deps.settings.get() };
        case 'settings:set':
          return { ok: true, data: deps.settings.set(command.settings) };
        case 'models:list': {
          const data = await deps.pipeline.call('models.list');
          return { ok: true, data };
        }
        case 'models:buildEngine': {
          // Engine compilation is GPU-specific and slow — the backend runs
          // trtexec and answers once the cached .engine exists. Shapes are
          // HxW so landscape 1080p is the ceiling for the dynamic profile.
          const data = await deps.pipeline.call('engine.build', {
            modelId: command.id,
            fp16: true,
            maxShape: '1080x1920',
          });
          return { ok: true, data };
        }
        case 'media:probe': {
          const data = await deps.pipeline.call('media.probe', { path: command.path });
          return { ok: true, data };
        }
        case 'files:pickVideo': {
          const win = BrowserWindow.fromWebContents(event.sender);
          if (win === null) return { ok: false, error: 'No window for dialog' };
          const result = await dialog.showOpenDialog(win, {
            properties: ['openFile'],
            filters: [
              { name: 'Video', extensions: ['mkv', 'mp4', 'mov', 'webm', 'avi', 'ts', 'gif'] },
            ],
          });
          return { ok: true, data: result.filePaths[0] ?? null };
        }
        case 'files:pickDirectory': {
          const win = BrowserWindow.fromWebContents(event.sender);
          if (win === null) return { ok: false, error: 'No window for dialog' };
          const result = await dialog.showOpenDialog(win, {
            properties: ['openDirectory', 'createDirectory'],
          });
          return { ok: true, data: result.filePaths[0] ?? null };
        }
        case 'window:minimize':
          BrowserWindow.fromWebContents(event.sender)?.minimize();
          return { ok: true, data: null };
        case 'window:maximizeToggle': {
          const win = BrowserWindow.fromWebContents(event.sender);
          if (!win) return { ok: true, data: null };
          if (win.isMaximized()) win.unmaximize();
          else win.maximize();
          return { ok: true, data: win.isMaximized() };
        }
        case 'window:close':
          BrowserWindow.fromWebContents(event.sender)?.close();
          return { ok: true, data: null };
      }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
}
