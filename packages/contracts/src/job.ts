import { z } from 'zod';

/**
 * A job is one unit of work in the queue: one input video, an ordered list of
 * processing steps and one output target.
 */
export const jobStepKindSchema = z.enum(['interpolate', 'upscale', 'restore']);
export type JobStepKind = z.infer<typeof jobStepKindSchema>;

export const interpolateStepSchema = z.object({
  kind: z.literal('interpolate'),
  /** Open: any model id from the catalog — curated or user-added. */
  model: z.string().min(1),
  backend: z.enum(['tensorrt', 'ncnn', 'directml', 'pytorch']),
  multiplier: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  sceneDetection: z.boolean(),
  sceneThreshold: z.number().min(0.05).max(1).default(0.18),
  frameskip: z.boolean(),
});

export const upscaleStepSchema = z.object({
  kind: z.literal('upscale'),
  /** Open: any model id from the catalog — curated or user-added. */
  model: z.string().min(1),
  backend: z.enum(['tensorrt', 'ncnn', 'directml', 'pytorch']),
  scale: z.union([z.literal(2), z.literal(4)]),
  fp16: z.boolean(),
  tiling: z.boolean(),
  tileSize: z
    .string()
    .regex(/^\d+x\d+$/)
    .optional(),
  numStreams: z.number().int().min(1).max(16),
});

/**
 * Restoration is a chain of independent, individually tuned modes composed in
 * a fixed, format-aware order: deband → temporal → ML denoise → spatial →
 * sharpen → grain. Every mode has its own enable flag and parameters.
 */
const debandModeSchema = z.object({
  /** neo-f3kdb on YUV444P16 — banded-gradient removal, anime's classic pass. */
  enabled: z.boolean().default(false),
  /** Banding detection radius in pixels. */
  range: z.number().int().min(1).max(255).default(15),
  /** Per-plane detection thresholds, 8-bit scale. */
  y: z.number().int().min(0).max(255).default(64),
  cb: z.number().int().min(0).max(255).default(64),
  cr: z.number().int().min(0).max(255).default(64),
});

const temporalModeSchema = z.object({
  /** neo-mv motion-compensated Degrain1 — true temporal denoise. */
  enabled: z.boolean().default(false),
  /** Motion threshold: higher = stronger smoothing of moving blocks. */
  thsad: z.number().int().min(16).max(2048).default(400),
  blockSize: z.union([z.literal(8), z.literal(16), z.literal(32)]).default(16),
});

const denoiseMLModeSchema = z.object({
  /** DPIR/DRUNet blind denoise — sigma comes from the frame-level noise map. */
  enabled: z.boolean().default(false),
  /** Noise level the model sees, 0-255 scale. */
  sigma: z.number().min(1).max(100).default(15),
});

const spatialModeSchema = z.object({
  /** neo-fft3d FFT-domain spatial denoise — complements temporal. */
  enabled: z.boolean().default(false),
  sigma: z.number().min(0.1).max(10).default(2),
  blockSize: z.union([z.literal(8), z.literal(16), z.literal(32)]).default(16),
});

const sharpenModeSchema = z.object({
  /** AMD CAS via akarin.Expr — contrast-adaptive, halo-free sharpening. */
  enabled: z.boolean().default(false),
  strength: z.number().min(0).max(1).default(0.4),
});

const grainModeSchema = z.object({
  /** AddGrain — re-introduce film grain, 8-bit-style sigma. */
  enabled: z.boolean().default(false),
  strength: z.number().min(0).max(20).default(4),
  seed: z.number().int().min(0).default(1),
});

const facesModeSchema = z.object({
  /** YuNet detect + CodeFormer restore, pasted back with a feathered mask. */
  enabled: z.boolean().default(false),
  /**
   * CodeFormer fidelity 0-1: 0 leans restoration (aggressive hallucination),
   * 1 leans identity preservation. Snaps to the compiled preset nearest.
   */
  fidelity: z.number().min(0).max(1).default(0.5),
  /** Fixed engine slots per frame — faces beyond this stay untouched. */
  maxFaces: z.number().int().min(1).max(8).default(4),
});

export const restoreStepSchema = z.object({
  kind: z.literal('restore'),
  /** ML denoiser model id (open catalog) — needed only when denoiseML is on. */
  model: z.string().min(1).nullish(),
  backend: z.enum(['tensorrt', 'directml']).default('tensorrt'),
  numStreams: z.number().int().min(1).max(16).default(4),
  deband: debandModeSchema.default({ enabled: false }),
  temporal: temporalModeSchema.default({ enabled: false }),
  denoiseML: denoiseMLModeSchema.default({ enabled: false }),
  spatial: spatialModeSchema.default({ enabled: false }),
  sharpen: sharpenModeSchema.default({ enabled: false }),
  grain: grainModeSchema.default({ enabled: false }),
  faces: facesModeSchema.default({ enabled: false }),
});

export const jobStepSchema = z.discriminatedUnion('kind', [
  interpolateStepSchema,
  upscaleStepSchema,
  restoreStepSchema,
]);
export type JobStep = z.infer<typeof jobStepSchema>;
export type InterpolateStep = z.infer<typeof interpolateStepSchema>;
export type UpscaleStep = z.infer<typeof upscaleStepSchema>;
export type RestoreStep = z.infer<typeof restoreStepSchema>;

export const outputSettingsSchema = z.object({
  /** null → main resolves it to the app's output folder (Documents/Outputs by default). */
  directory: z.string().nullable(),
  container: z.enum(['mkv', 'mp4', 'webm']),
  videoCodec: z.enum(['auto', 'av1', 'hevc', 'h264', 'libx265', 'libx264']),
  quality: z.number().int().min(1).max(51).default(18),
  hardwareEncoder: z.boolean().default(true),
  bitDepth: z.enum(['8', '10']).default('8'),
});
export type OutputSettings = z.infer<typeof outputSettingsSchema>;

export const jobSpecSchema = z.object({
  id: z.string().uuid(),
  inputPath: z.string().min(1),
  output: outputSettingsSchema,
  steps: z.array(jobStepSchema).min(1),
  createdAt: z.number().int(),
});
export type JobSpec = z.infer<typeof jobSpecSchema>;

export const jobStatusSchema = z.enum(['queued', 'running', 'completed', 'failed', 'cancelled']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const jobStateSchema = z.object({
  spec: jobSpecSchema,
  status: jobStatusSchema,
  progress: z.number().min(0).max(1),
  fps: z.number().nullable(),
  etaSeconds: z.number().nullable(),
  currentFrame: z.number().nullable(),
  totalFrames: z.number().nullable(),
  error: z.string().nullable(),
  startedAt: z.number().nullable(),
  finishedAt: z.number().nullable(),
});
export type JobState = z.infer<typeof jobStateSchema>;
