import { z } from 'zod';

/**
 * Main ⇄ python backend protocol (one JSON object per line over stdio).
 *
 * Requests carry an integer `id`; the backend replies once per request with the same id.
 * A long-running command (`job.run`) replies as soon as the work is accepted and reports
 * through events instead. Events carry no id and are matched to jobs by `jobId`.
 */

/** Bumped on any incompatible change; both sides refuse to talk when they disagree. */
export const PROTOCOL_VERSION = 1;

export const backendErrorCodeSchema = z.enum([
  /** The payload does not describe valid work. */
  'bad-request',
  'unknown-command',
  /** A model, plugin or engine the work depends on is not installed. */
  'not-found',
  /** A runtime binary the work needs (ffmpeg, VSPipe, the engine builder) is missing. */
  'unavailable',
  /** A job is already running — the GPU serves one at a time. */
  'busy',
  'engine-failed',
  'cancelled',
  /** VSPipe or ffmpeg failed, or the render is incomplete. */
  'pipeline-failed',
  /** The graphics card ran out of memory while inferring — VSPipe said so in its log. */
  'gpu-memory',
  /** The disk ran out of room while a pass of the video was being saved. */
  'disk-space',
  'internal',
]);
export type BackendErrorCode = z.infer<typeof backendErrorCodeSchema>;

/** An error that crosses a process boundary: the code decides, the message goes to the log. */
export const backendErrorSchema = z.object({
  code: backendErrorCodeSchema,
  message: z.string(),
});
export type BackendError = z.infer<typeof backendErrorSchema>;

export const backendCommandSchema = z.enum([
  'system.info',
  'models.list',
  'media.probe',
  'engine.build',
  'job.run',
  'job.cancel',
  /** Freezes the running job's processes where they stand; `job.resume` lets them go on. */
  'job.pause',
  'job.resume',
  /** A few seconds of a medium through the chain, kept on disk for a project. */
  'blocks.process',
  /** A project as one file: its clips composed on the canvas and encoded once. */
  'export.run',
  'export.cancel',
  'shutdown',
]);
export type BackendCommand = z.infer<typeof backendCommandSchema>;

export const backendRequestSchema = z.object({
  id: z.number().int(),
  cmd: backendCommandSchema,
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type BackendRequest = z.infer<typeof backendRequestSchema>;

export const backendResponseSchema = z.object({
  id: z.number().int(),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: backendErrorSchema.optional(),
});
export type BackendResponse = z.infer<typeof backendResponseSchema>;

/** What a running job is doing right now, in order. */
export const jobStageSchema = z.enum(['engine', 'render', 'mux']);
export type JobStage = z.infer<typeof jobStageSchema>;

/** A file a finished piece of work wrote, and how big it came out. */
export const writtenFileSchema = z.object({
  path: z.string(),
  bytes: z.number().int().nonnegative(),
});
export type WrittenFile = z.infer<typeof writtenFileSchema>;

/** How far a piece of work is, in numbers: a job's, a block's or an export's. */
const measuredSchema = z.object({
  frame: z.number().int(),
  totalFrames: z.number().int(),
  fps: z.number().nullable(),
  etaSeconds: z.number().nullable(),
});

export const backendEventSchema = z.discriminatedUnion('type', [
  /** First line the backend writes: the process is up and speaks `protocol`. */
  z.object({ type: z.literal('ready'), protocol: z.number().int() }),
  z.object({
    type: z.literal('job.stage'),
    jobId: z.string(),
    stage: jobStageSchema,
    label: z.string(),
  }),
  measuredSchema.extend({ type: z.literal('job.progress'), jobId: z.string() }),
  z.object({ type: z.literal('job.log'), jobId: z.string(), line: z.string() }),
  z.object({
    type: z.literal('job.done'),
    jobId: z.string(),
    ok: z.boolean(),
    error: backendErrorSchema.optional(),
    /** The file a finished job wrote and how big it came out. */
    output: writtenFileSchema.optional(),
  }),
  z.object({
    type: z.literal('engine.progress'),
    buildId: z.string(),
    phase: z.enum(['parsing', 'building', 'refitting', 'done']),
  }),
  /** How far a block is, told the way a job's progress is. */
  measuredSchema.extend({ type: z.literal('block.progress'), blockId: z.string() }),
  /** A block that ended says why when it failed: there is no log of a block to look in. */
  z
    .object({
      type: z.literal('block.done'),
      blockId: z.string(),
      ok: z.boolean(),
      error: backendErrorSchema.optional(),
    })
    .refine((event) => event.ok || event.error !== undefined, {
      message: 'A block that failed names why',
      path: ['error'],
    }),
  /** How an export goes, told the way a job's does — about the export, never about a job. */
  z.object({
    type: z.literal('export.stage'),
    exportId: z.string(),
    stage: jobStageSchema,
    label: z.string(),
  }),
  measuredSchema.extend({ type: z.literal('export.progress'), exportId: z.string() }),
  z.object({ type: z.literal('export.log'), exportId: z.string(), line: z.string() }),
  z
    .object({
      type: z.literal('export.done'),
      exportId: z.string(),
      ok: z.boolean(),
      error: backendErrorSchema.optional(),
      output: writtenFileSchema.optional(),
    })
    .refine((event) => event.ok || event.error !== undefined, {
      message: 'An export that failed names why',
      path: ['error'],
    }),
]);
export type BackendEvent = z.infer<typeof backendEventSchema>;
