import { z } from 'zod';
import { numStreamsSchema, stepIdSchema } from './step-fields.js';

/**
 * The six enhancement passes that a restore step used to bundle, each as a
 * standalone step of the chain. They carry the same numbers their mode did;
 * none carries an `enabled` flag — being in the chain is being on.
 */

export const debandStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('deband'),
  /** Banding detection radius in pixels. */
  range: z.number().int().min(1).max(255).default(15),
  /** Per-plane detection thresholds, 8-bit scale. */
  y: z.number().int().min(0).max(255).default(64),
  cb: z.number().int().min(0).max(255).default(64),
  cr: z.number().int().min(0).max(255).default(64),
});

export const temporalStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('temporal'),
  /** Motion threshold: higher = stronger smoothing of moving blocks. */
  thsad: z.number().int().min(16).max(2048).default(400),
  blockSize: z.union([z.literal(8), z.literal(16), z.literal(32)]).default(16),
});

export const denoiseStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('denoise'),
  /** Open: any model id from the catalog — curated or user-added. */
  model: z.string().min(1),
  /** Noise level the model sees, 0-255 scale. */
  sigma: z.number().min(1).max(100).default(15),
  numStreams: numStreamsSchema,
});

export const spatialStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('spatial'),
  sigma: z.number().min(0.1).max(10).default(2),
  blockSize: z.union([z.literal(8), z.literal(16), z.literal(32)]).default(16),
});

export const sharpenStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('sharpen'),
  /** Contrast-adaptive, halo-free sharpening: 0 leaves the picture alone. */
  strength: z.number().min(0).max(1).default(0.4),
});

export const grainStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('grain'),
  /** Re-introduced film grain, 8-bit-style sigma. */
  strength: z.number().min(0).max(20).default(4),
  seed: z.number().int().min(0).default(1),
});

export type DebandStep = z.infer<typeof debandStepSchema>;
export type TemporalStep = z.infer<typeof temporalStepSchema>;
export type DenoiseStep = z.infer<typeof denoiseStepSchema>;
export type SpatialStep = z.infer<typeof spatialStepSchema>;
export type SharpenStep = z.infer<typeof sharpenStepSchema>;
export type GrainStep = z.infer<typeof grainStepSchema>;
