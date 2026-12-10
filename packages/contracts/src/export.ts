import { z } from 'zod';
import { jobStageSchema, writtenFileSchema } from './backend-protocol.js';
import { jobFailureSchema, whenDoneSchema } from './job.js';
import { projectSchema } from './project.js';

/**
 * A project asked of the backend as one file: the project as it stands, and where each medium's
 * processed material lives. A project that only cuts names no folder.
 */
export const exportRequestSchema = z.object({
  /** The request's id; everything the backend says about the export carries it. */
  id: z.string().uuid(),
  project: projectSchema,
  /** By media id: the folder holding the blocks the project's chain made of that medium. */
  processed: z.record(z.string().uuid(), z.string().min(1)),
});
export type ExportRequest = z.infer<typeof exportRequestSchema>;

/** Where an export stands, in the order it goes. */
export const exportStatusSchema = z.enum(['blocks', 'composing', 'done', 'failed', 'cancelled']);
export type ExportStatus = z.infer<typeof exportStatusSchema>;

/**
 * How one export stands, told to the renderer as it goes. First the blocks it needs are made,
 * then the backend composes the file; the end is whichever way it ended.
 */
export const exportStateSchema = z
  .object({
    /** The export's own id; another export is another id. */
    id: z.string().uuid(),
    status: exportStatusSchema,
    /** What the backend is doing with the file while it composes; null the rest of the time. */
    stage: jobStageSchema.nullable(),
    /** How many of the blocks the export needs are made, and how many it needs. */
    blocksDone: z.number().int().min(0),
    blocksTotal: z.number().int().min(0),
    /** How far composing the file is; nothing until then. */
    progress: z.number().min(0).max(1),
    /** The file a finished export wrote; null until it has written one. */
    output: writtenFileSchema.nullable(),
    /** Why an export that failed could not be made; null every other way it can stand. */
    error: jobFailureSchema.nullable(),
    /** What the computer does once the export ends and nothing else is running. */
    whenDone: whenDoneSchema,
  })
  .refine((state) => state.blocksDone <= state.blocksTotal, {
    message: 'An export cannot have more blocks made than it needs',
    path: ['blocksDone'],
  });
export type ExportState = z.infer<typeof exportStateSchema>;
