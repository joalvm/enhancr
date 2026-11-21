import { z } from 'zod';
import type { AppSettings, JobSpec, JobState } from './index';

/**
 * Renderer ⇄ main IPC contract.
 *
 * Commands are request/response; events are main → renderer pushes.
 * The preload bridge exposes exactly this interface — nothing else reaches
 * the main process from the renderer.
 */

export const ipcCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('system:getInfo') }),
  z.object({ type: z.literal('jobs:list') }),
  z.object({ type: z.literal('jobs:create'), spec: z.custom<JobSpec>() }),
  z.object({ type: z.literal('jobs:cancel'), id: z.string() }),
  z.object({ type: z.literal('jobs:remove'), id: z.string() }),
  z.object({ type: z.literal('jobs:retry'), id: z.string() }),
  z.object({ type: z.literal('settings:get') }),
  z.object({ type: z.literal('settings:set'), settings: z.custom<AppSettings>() }),
  z.object({ type: z.literal('models:list') }),
  z.object({ type: z.literal('models:buildEngine'), id: z.string() }),
  z.object({ type: z.literal('files:pickVideo') }),
  z.object({ type: z.literal('files:pickDirectory') }),
  z.object({ type: z.literal('media:probe'), path: z.string() }),
  z.object({ type: z.literal('window:minimize') }),
  z.object({ type: z.literal('window:maximizeToggle') }),
  z.object({ type: z.literal('window:close') }),
]);

export type IpcCommand = z.infer<typeof ipcCommandSchema>;

export const ipcResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type IpcResult = z.infer<typeof ipcResultSchema>;

export const ipcEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('job:updated'), state: z.custom<JobState>() }),
  z.object({ type: z.literal('job:removed'), id: z.string() }),
  z.object({ type: z.literal('job:log'), id: z.string(), line: z.string() }),
  z.object({ type: z.literal('pipeline:status'), connected: z.boolean() }),
]);

export type IpcEvent = z.infer<typeof ipcEventSchema>;

export type RendererApi = {
  invoke(command: IpcCommand): Promise<IpcResult>;
  onEvent(listener: (event: IpcEvent) => void): () => void;
};
