import {
  type IpcCommand,
  type IpcEvent,
  type IpcResult,
  ipcCommandSchema,
  ipcEventSchema,
} from '@contracts';
import { contextBridge, ipcRenderer } from 'electron';

const api = {
  invoke: async (command: IpcCommand): Promise<IpcResult> => {
    const parsed = ipcCommandSchema.safeParse(command);
    if (!parsed.success) {
      return { ok: false, error: `Invalid command: ${parsed.error.message}` };
    }
    return ipcRenderer.invoke('command', command) as Promise<IpcResult>;
  },
  onEvent: (listener: (event: IpcEvent) => void): (() => void) => {
    const wrapped = (_: unknown, raw: unknown): void => {
      const parsed = ipcEventSchema.safeParse(raw);
      if (parsed.success) listener(parsed.data);
    };
    ipcRenderer.on('event', wrapped);
    return () => {
      ipcRenderer.removeListener('event', wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('enhancr', api);
