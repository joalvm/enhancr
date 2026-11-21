import { z } from 'zod';

/**
 * Main ⇄ python backend protocol (one JSON object per line over stdio).
 *
 * Requests carry an integer `id`; the backend replies once per request with
 * the same id. Progress/log events carry no id and are matched to jobs by
 * `jobId`.
 */

export const backendRequestSchema = z.object({
  id: z.number().int(),
  cmd: z.enum([
    'system.info',
    'engine.build',
    'engine.list',
    'models.list',
    'media.probe',
    'job.run',
    'job.cancel',
    'shutdown',
  ]),
  payload: z.record(z.unknown()).default({}),
});
export type BackendRequest = z.infer<typeof backendRequestSchema>;

export const backendResponseSchema = z.object({
  id: z.number().int(),
  ok: z.boolean(),
  result: z.unknown().optional(),
  error: z.string().optional(),
});
export type BackendResponse = z.infer<typeof backendResponseSchema>;

export const backendEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('job.progress'),
    jobId: z.string(),
    frame: z.number().int(),
    totalFrames: z.number().int(),
    fps: z.number().nullable(),
    etaSeconds: z.number().nullable(),
  }),
  z.object({
    type: z.literal('job.log'),
    jobId: z.string(),
    line: z.string(),
  }),
  z.object({
    type: z.literal('job.done'),
    jobId: z.string(),
    ok: z.boolean(),
    error: z.string().optional(),
  }),
  z.object({
    type: z.literal('engine.progress'),
    jobId: z.string(),
    phase: z.enum(['parsing', 'building', 'refitting', 'done']),
  }),
]);
export type BackendEvent = z.infer<typeof backendEventSchema>;
