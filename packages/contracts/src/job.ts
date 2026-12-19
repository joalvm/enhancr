import { z } from 'zod';
import { backendErrorCodeSchema, jobStageSchema } from './backend-protocol.js';

/**
 * A job is one unit of work in the queue: one input video, an ordered list of
 * processing steps and one output target. Every step accepts any frame size and
 * format — the chain never assumes a resolution, aspect ratio or frame rate.
 */

/** Stable identity of one step inside a chain: the UI keys and reorders by it. */
const stepIdSchema = z
  .string()
  .uuid()
  .default(() => crypto.randomUUID());

const numStreamsSchema = z.number().int().min(1).max(16).default(4);

/** The standard sizes a picture can be asked in, by its short side: 720p, 1080p, 2K and 4K. */
export const OUTPUT_SIZES = [720, 1080, 1440, 2160] as const;
export type OutputSize = (typeof OUTPUT_SIZES)[number];

/** The most frames a second a result may have. */
export const MAX_FRAME_RATE = 60;

const outputSizeSchema = z.literal(OUTPUT_SIZES);

export const jobStepKindSchema = z.enum(['interpolate', 'upscale', 'restore']);
export type JobStepKind = z.infer<typeof jobStepKindSchema>;

export const interpolateStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('interpolate'),
  /** Open: any model id from the catalog — curated or user-added. */
  model: z.string().min(1),
  multiplier: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  sceneDetection: z.boolean(),
  /** 0.05–1 — lower is more sensitive. */
  sceneThreshold: z.number().min(0.05).max(1).default(0.18),
  numStreams: numStreamsSchema,
});
export type InterpolateStep = z.infer<typeof interpolateStepSchema>;

export const upscaleStepSchema = z.object({
  id: stepIdSchema,
  kind: z.literal('upscale'),
  /** Open: any model id from the catalog — curated or user-added. */
  model: z.string().min(1),
  /**
   * Short side the picture must end with, whatever the model's factor. Absent only in
   * chains saved before sizes existed — then the model's own factor stands.
   */
  size: outputSizeSchema.optional(),
  /** Tile the frame before inference — for low VRAM. Larger frames tile on their own. */
  tiling: z.boolean().default(false),
  /** Tile size as `<width>x<height>`; the model's natural tile when omitted. */
  tileSize: z
    .string()
    .regex(/^\d+x\d+$/)
    .optional(),
  numStreams: numStreamsSchema,
});
export type UpscaleStep = z.infer<typeof upscaleStepSchema>;

/**
 * Restoration is a chain of independent, individually tuned modes composed in
 * a fixed, format-aware order: deband → temporal → ML denoise → spatial →
 * sharpen → grain → faces. Every mode has its own enable flag and parameters.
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
  id: stepIdSchema,
  kind: z.literal('restore'),
  /** ML denoiser model id (open catalog) — needed only when denoiseML is on. */
  model: z.string().min(1).nullish(),
  numStreams: numStreamsSchema,
  deband: debandModeSchema.prefault({ enabled: false }),
  temporal: temporalModeSchema.prefault({ enabled: false }),
  denoiseML: denoiseMLModeSchema.prefault({ enabled: false }),
  spatial: spatialModeSchema.prefault({ enabled: false }),
  sharpen: sharpenModeSchema.prefault({ enabled: false }),
  grain: grainModeSchema.prefault({ enabled: false }),
  faces: facesModeSchema.prefault({ enabled: false }),
});
export type RestoreStep = z.infer<typeof restoreStepSchema>;

export const jobStepSchema = z.discriminatedUnion('kind', [
  interpolateStepSchema,
  upscaleStepSchema,
  restoreStepSchema,
]);
export type JobStep = z.infer<typeof jobStepSchema>;

export const outputSettingsSchema = z.object({
  /** null → main resolves it to the app's output folder (Documents/Outputs by default). */
  directory: z.string().nullable(),
  container: z.enum(['mkv', 'mp4', 'webm']),
  videoCodec: z.enum(['auto', 'hevc', 'h264', 'av1']).default('auto'),
  /** 1–51: lower is better quality and larger files. */
  quality: z.number().int().min(1).max(51).default(18),
  /** Prefer the hardware encoder when the machine has one; software otherwise. */
  hardwareEncoder: z.boolean().default(true),
});
export type OutputSettings = z.infer<typeof outputSettingsSchema>;

/** A stretch of the source in frames, `start` included and `end` left out. */
export const frameRangeSchema = z
  .object({ start: z.number().int().min(0), end: z.number().int().min(1) })
  .refine((range) => range.end > range.start, { message: 'A range ends after it starts' });
export type FrameRange = z.infer<typeof frameRangeSchema>;

export const jobSpecSchema = z.object({
  id: z.string().uuid(),
  inputPath: z.string().min(1),
  output: outputSettingsSchema,
  steps: z.array(jobStepSchema).min(1),
  createdAt: z.number().int(),
  /**
   * Only for a preview: render this stretch of the source alone, with no sound,
   * to a file the player can open. A queued job never carries one.
   */
  preview: frameRangeSchema.optional(),
});
export type JobSpec = z.infer<typeof jobSpecSchema>;

export const jobStatusSchema = z.enum(['queued', 'running', 'completed', 'failed', 'cancelled']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

/** Machine-readable failure cause across backend and transport, translated in the UI. */
export const jobErrorCodeSchema = z.enum([
  ...backendErrorCodeSchema.options,
  'disconnected',
  'timeout',
  'protocol',
  'unknown',
]);
export type JobErrorCode = z.infer<typeof jobErrorCodeSchema>;

/** A failure as a state names it: the code decides what the interface says, the message goes to the log. */
export const jobFailureSchema = z.object({ code: jobErrorCodeSchema, message: z.string() });
export type JobFailure = z.infer<typeof jobFailureSchema>;

export const jobStateSchema = z.object({
  spec: jobSpecSchema,
  status: jobStatusSchema,
  /** What a running job is doing; null when idle or finished. */
  stage: jobStageSchema.nullable().default(null),
  progress: z.number().min(0).max(1),
  fps: z.number().nullable(),
  etaSeconds: z.number().nullable(),
  currentFrame: z.number().nullable(),
  totalFrames: z.number().nullable(),
  error: z.string().nullable(),
  /** Machine-readable error code for localized display; raw detail stays in `error` and logs. */
  errorCode: jobErrorCodeSchema.nullable().default(null),
  startedAt: z.number().nullable(),
  finishedAt: z.number().nullable(),
  /** The file a finished job wrote; null until it has written one. */
  outputPath: z.string().nullable().default(null),
  outputBytes: z.number().nullable().default(null),
});
export type JobState = z.infer<typeof jobStateSchema>;

/**
 * Whether the queue takes the next job by itself. `running` works through it,
 * `paused` holds the job on the GPU where it stands, `idle` waits to be started.
 */
export const queueModeSchema = z.enum(['running', 'paused', 'idle']);
export type QueueMode = z.infer<typeof queueModeSchema>;

/** What the computer does once the queue has nothing left. Never kept between runs of the app. */
export const whenDoneSchema = z.enum(['nothing', 'quit', 'sleep', 'shutdown']);
export type WhenDone = z.infer<typeof whenDoneSchema>;

export const queueStateSchema = z.object({ mode: queueModeSchema, whenDone: whenDoneSchema });
export type QueueState = z.infer<typeof queueStateSchema>;

/** Where a preview stands: waiting for the GPU, rendering, ready to play, or failed. */
export const previewStatusSchema = z.enum(['waiting', 'running', 'ready', 'failed']);

export const previewStateSchema = z.object({
  /** The preview's own id; a newer request replaces an older one. */
  id: z.string().uuid(),
  status: previewStatusSchema,
  range: frameRangeSchema,
  progress: z.number().min(0).max(1),
  /** The rendered stretch, once it is ready. */
  file: z.string().nullable(),
  error: z.string().nullable(),
  /** Why it failed, the way a job names it; null until it does. */
  errorCode: jobErrorCodeSchema.nullable(),
});
export type PreviewState = z.infer<typeof previewStateSchema>;
