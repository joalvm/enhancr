import { z } from 'zod';

/**
 * A job is one unit of work in the queue: one input video, an ordered list of
 * processing steps and one output target.
 */
export const jobStepKindSchema = z.enum(['interpolate', 'upscale', 'restore']);
export type JobStepKind = z.infer<typeof jobStepKindSchema>;

export const interpolateStepSchema = z.object({
  kind: z.literal('interpolate'),
  model: z.enum(['rife-4.26', 'rife-4.26-heavy', 'gmfss-fortuna', 'gmfss-union']),
  backend: z.enum(['tensorrt', 'ncnn', 'directml', 'pytorch']),
  multiplier: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  sceneDetection: z.boolean(),
  sceneThreshold: z.number().min(0.05).max(1).default(0.18),
  frameskip: z.boolean(),
});

export const upscaleStepSchema = z.object({
  kind: z.literal('upscale'),
  model: z.enum([
    'span-anime',
    'span-photo',
    'figsr',
    'realesrgan-animevideo',
    'realesrgan-photo',
    'shufflecugan',
    'realcugan',
  ]),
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

export const restoreStepSchema = z.object({
  kind: z.literal('restore'),
  model: z.enum(['dpir', 'scunet']),
  backend: z.enum(['tensorrt', 'directml']),
  task: z.enum(['denoise', 'deblur']),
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
  /** null → backend writes next to the input file with its own naming scheme. */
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
