import { z } from 'zod';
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
