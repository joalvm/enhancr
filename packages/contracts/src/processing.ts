import { z } from 'zod';
import { jobErrorCodeSchema, jobStepSchema } from './job.js';
import { videoShapeSchema } from './media.js';

/** How a block is named wherever it is asked for or spoken of: its medium, and its place in it. */
const blockPlaceSchema = z.object({
  /** The medium it is cut from, as the project lists it. */
  media: z.string().uuid(),
  /** The block's place in the medium, the first being 0. */
  index: z.number().int().min(0),
});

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
 * A block the project needs, said the way the project knows it. It names no recipe and no folder:
 * the chain it goes through is the target's, and where its material goes is for main to decide.
 */
export const blockWantedSchema = blockPlaceSchema.extend(
  blockRequestSchema.pick({ source: true, frameCount: true, fpsNum: true, fpsDen: true }).shape,
);
export type BlockWanted = z.infer<typeof blockWantedSchema>;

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

/**
 * What a project asks to have made: the chain its blocks go through — one recipe for them all —
 * and the blocks that need it, already in the order they are to be taken.
 */
export const processingTargetSchema = z.object({
  /** The project whose material this is; its folder holds it. */
  project: z.string().uuid(),
  steps: z.array(jobStepSchema).min(1),
  blocks: z.array(blockWantedSchema),
});
export type ProcessingTarget = z.infer<typeof processingTargetSchema>;

/** A failure as the backend names it: the code decides, the message goes to the log. */
const failureCodeSchema = z.object({ code: jobErrorCodeSchema, message: z.string() });

/**
 * Where the making of a target stands — small, to be pushed as it changes and as it goes. The
 * renderer learns which blocks are on disk from `processing:inventory`; this says how many.
 */
export const processingStateSchema = z.object({
  /** Blocks of the target already on disk. */
  done: z.number().int().min(0),
  /** Blocks of the target still to be made, the one being made left out. */
  pending: z.number().int().min(0),
  /** The block the scheduler holds — on the card, or waiting for it — and how far it is; null when it holds none. */
  active: z.object({ block: blockPlaceSchema, progress: z.number().min(0).max(1) }).nullable(),
  /** The block that could not be made and why, which stops the making; null while it can go on. */
  failure: z.object({ block: blockPlaceSchema, error: failureCodeSchema }).nullable(),
});
export type ProcessingState = z.infer<typeof processingStateSchema>;

/** For each block asked of `processing:inventory`, in the order it was asked: whether it is on disk. */
export const processingInventorySchema = z.array(z.boolean());
export type ProcessingInventory = z.infer<typeof processingInventorySchema>;
