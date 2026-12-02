import {
  type IpcCommand,
  type IpcEvent,
  type IpcResult,
  ipcCommandSchema,
  ipcEventSchema,
  type RendererApi,
} from '@contracts';
import { contextBridge, ipcRenderer, webUtils } from 'electron';

const api: RendererApi = {
  invoke: async (command: IpcCommand): Promise<IpcResult> => {
    const parsed = ipcCommandSchema.safeParse(command);

    if (!parsed.success) {
      return { ok: false, error: `Invalid command: ${parsed.error.message}` };
    }

    return (await ipcRenderer.invoke('command', parsed.data)) as IpcResult;
  },

  onEvent: (listener: (event: IpcEvent) => void): (() => void) => {
    const wrapped = (_: unknown, raw: unknown): void => {
      const parsed = ipcEventSchema.safeParse(raw);

      if (parsed.success) {
        listener(parsed.data);
      }
    };
    ipcRenderer.on('event', wrapped);

    return () => {
      ipcRenderer.removeListener('event', wrapped);
    };
  },

  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
};

contextBridge.exposeInMainWorld('enhancr', api);
