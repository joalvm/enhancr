import { z } from 'zod';
import { exportStateSchema } from './export.js';
import {
  frameRangeSchema,
  jobSpecSchema,
  jobStateSchema,
  previewStateSchema,
  queueStateSchema,
  whenDoneSchema,
} from './job.js';
import { processingStateSchema, processingTargetSchema } from './processing.js';
import { projectSchema } from './project.js';
import { appSettingsSchema, themeIdSchema } from './settings.js';

/** What is true of the app at one moment: pushed as it changes, and there for the asking. */
export const appStateSchema = z.object({
  /** Whether the backend answers. */
  connected: z.boolean(),
  /** Whether the window fills the screen. */
  maximized: z.boolean(),
});
export type AppState = z.infer<typeof appStateSchema>;

/**
 * Renderer ⇄ main IPC contract.
 *
 * Commands are request/response; events are main → renderer pushes.
 * The preload bridge exposes exactly this interface — nothing else reaches
 * the main process from the renderer.
 */

export const ipcCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('system:getInfo') }),
  /** What the app knows about itself right now; a window that loads late asks instead of waiting to be told. */
  z.object({ type: z.literal('app:getState') }),
  /** Syncs Electron nativeTheme and BrowserWindow background with the active renderer theme. */
  z.object({ type: z.literal('app:setAppearance'), theme: themeIdSchema }),
  z.object({ type: z.literal('jobs:list') }),
  /** `start` also sets the queue going: "Process now" against "Add to queue". */
  z.object({
    type: z.literal('jobs:create'),
    spec: jobSpecSchema,
    start: z.boolean().default(false),
  }),
  z.object({ type: z.literal('jobs:cancel'), id: z.string() }),
  z.object({ type: z.literal('jobs:remove'), id: z.string() }),
  /** `tiled` retries with every upscale in tiles — the way out of a card that ran out of memory. */
  z.object({ type: z.literal('jobs:retry'), id: z.string(), tiled: z.boolean().default(false) }),
  /** Opens the folder a finished job wrote its video to — never an arbitrary path from the renderer. */
  z.object({ type: z.literal('jobs:reveal'), id: z.string() }),
  /** Opens a finished job's video in the app the system plays it with. */
  z.object({ type: z.literal('jobs:open'), id: z.string() }),
  /** Every job's id in the order the queue should take them. */
  z.object({ type: z.literal('jobs:reorder'), ids: z.array(z.string()) }),
  /** Takes the finished and cancelled jobs out of the list. */
  z.object({ type: z.literal('jobs:clearFinished') }),
  z.object({ type: z.literal('queue:getState') }),
  /** Pauses the queue, holding the running job where it stands — or sets it going again. */
  z.object({ type: z.literal('queue:setPaused'), paused: z.boolean() }),
  z.object({ type: z.literal('queue:setWhenDone'), whenDone: whenDoneSchema }),
  /** Renders a stretch of the video through the chain, ahead of the queue. */
  z.object({
    type: z.literal('preview:start'),
    spec: jobSpecSchema.omit({ preview: true }),
    range: frameRangeSchema,
  }),
  z.object({ type: z.literal('preview:cancel') }),
  z.object({ type: z.literal('settings:get') }),
  z.object({ type: z.literal('settings:set'), settings: appSettingsSchema }),
  z.object({ type: z.literal('models:list') }),
  z.object({ type: z.literal('models:buildEngine'), id: z.string() }),
  z.object({ type: z.literal('files:pickVideo') }),
  z.object({ type: z.literal('files:pickDirectory') }),
  /** Opens one of the app's own folders in the file manager. */
  z.object({ type: z.literal('shell:openFolder'), folder: z.enum(['outputs', 'models']) }),
  z.object({ type: z.literal('media:probe'), path: z.string() }),
  /** Makes an empty project on disk and answers it. */
  z.object({ type: z.literal('project:create') }),
  z.object({ type: z.literal('project:open'), id: z.string().uuid() }),
  z.object({ type: z.literal('project:save'), project: projectSchema }),
  z.object({ type: z.literal('project:list') }),
  z.object({ type: z.literal('project:delete'), id: z.string().uuid() }),
  /** Hands main what the project needs made, in order: the blocks on disk are left alone, the rest are made one by one. */
  z.object({ type: z.literal('processing:setTarget'), target: processingTargetSchema }),
  /** Takes the target away: nothing more is started, and the block being made finishes. */
  z.object({ type: z.literal('processing:stop') }),
  /** Asks, for each block of a target in its order, whether it is already on disk. */
  z.object({ type: z.literal('processing:inventory'), target: processingTargetSchema }),
  /** Exports the project as it stands: main makes the blocks it needs first, then asks for the file. */
  z.object({ type: z.literal('export:start'), project: projectSchema }),
  /** Stops the export under way; a file it had half written is gone when it stops. */
  z.object({ type: z.literal('export:cancel') }),
  /** What the computer does once the export ends and nothing else is running. */
  z.object({ type: z.literal('export:setWhenDone'), whenDone: whenDoneSchema }),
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
  z.object({ type: z.literal('job:updated'), state: jobStateSchema }),
  z.object({ type: z.literal('job:removed'), id: z.string() }),
  z.object({ type: z.literal('job:log'), id: z.string(), line: z.string() }),
  /** The queue's jobs in their new order, every id. */
  z.object({ type: z.literal('jobs:ordered'), ids: z.array(z.string()) }),
  z.object({ type: z.literal('queue:state'), state: queueStateSchema }),
  /** A preview moved on; null once it is cancelled or replaced by nothing. */
  z.object({ type: z.literal('preview:state'), state: previewStateSchema.nullable() }),
  /** Where the making of the target stands; pushed as it changes and as it goes. */
  z.object({ type: z.literal('processing:state'), state: processingStateSchema }),
  /** How the export stands — null until one is started; pushed as it goes. */
  z.object({ type: z.literal('export:state'), state: exportStateSchema.nullable() }),
  z.object({ type: z.literal('pipeline:status'), connected: z.boolean() }),
  /** Whether the window fills the screen; sent on load and on every change. */
  z.object({ type: z.literal('window:state'), maximized: z.boolean() }),
  z.object({
    type: z.literal('engine:progress'),
    buildId: z.string(),
    phase: z.enum(['parsing', 'building', 'refitting', 'done']),
  }),
]);
export type IpcEvent = z.infer<typeof ipcEventSchema>;

export type RendererApi = {
  invoke(command: IpcCommand): Promise<IpcResult>;
  onEvent(listener: (event: IpcEvent) => void): () => void;
  /** Absolute path of a file the user dropped on the window. */
  getPathForFile(file: File): string;
};
