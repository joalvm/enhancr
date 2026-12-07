import { z } from 'zod';
import { jobStepSchema } from './job.js';
import { videoShapeSchema } from './media.js';

/**
 * One block of a medium asked of the backend: a few seconds of the source that go through the
 * whole chain and stay on disk as the project's processed material.
 */
export const blockRequestSchema = z.object({
  /** The request's id; everything the backend says about the block carries it. */
  id: z.string().uuid(),
  /** The medium's file, where it is. */
  source: z.string().min(1),
  /** What the medium holds, as it was probed: its blocks are cut from these. */
  frameCount: z.number().int().min(1),
  fpsNum: z.number().int().min(1),
  fpsDen: z.number().int().min(1),
  /** The block's place in the medium, the first being 0. */
  index: z.number().int().min(0),
  /** The chain the project gives this medium now. */
  steps: z.array(jobStepSchema).min(1),
  /** The recipe's fingerprint: a block made by another recipe is another block. */
  recipe: z.string().min(1),
  /** Where this medium's blocks made by this recipe live, inside the project. */
  folder: z.string().min(1),
});
export type BlockRequest = z.infer<typeof blockRequestSchema>;

/**
 * A block's manifest: what it left on disk. It is written last and all at once, so a block is
 * done exactly when its manifest is there — never before, and never without its files.
 */
export const blockDoneSchema = videoShapeSchema
  .extend({
    index: z.number().int().min(0),
    /** The recipe that made it: another recipe's block does not stand in for it. */
    recipe: z.string().min(1),
    /** The medium's frames the block holds: `start` in, `end` out. */
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    /** What the chain made of them — the context around them is cut off. */
    frames: z.number().int().min(1),
  })
  .refine((block) => block.end > block.start, {
    message: 'A block ends after it starts',
    path: ['end'],
  });
export type BlockDone = z.infer<typeof blockDoneSchema>;
