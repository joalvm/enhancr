import { z } from 'zod';

/** The step fields more than one step schema carries: its identity and its stream count. */

/** Stable identity of one step inside a chain: the UI keys and reorders by it. */
export const stepIdSchema = z
  .string()
  .uuid()
  .default(() => crypto.randomUUID());

export const numStreamsSchema = z.number().int().min(1).max(16).default(4);
