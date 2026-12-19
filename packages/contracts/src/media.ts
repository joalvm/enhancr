import { z } from 'zod';

export const mediaStreamSchema = z.object({
  index: z.number().int(),
  type: z.enum(['video', 'audio', 'subtitle', 'attachment', 'data']),
  codec: z.string(),
});
export type MediaStream = z.infer<typeof mediaStreamSchema>;

/**
 * The shape of a video: its size in pixels and its exact frame rate. A canvas, a medium and a
 * block made from one each say it of themselves.
 */
export const videoShapeSchema = z.object({
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  fpsNum: z.number().int().min(1),
  fpsDen: z.number().int().min(1),
});

/**
 * What the source really is — the builder shows it and the output follows it.
 * Nothing here is assumed: a file may declare no frame count, no duration or
 * no pixel format, and every such field is null instead of a guess.
 */
export const videoProbeSchema = z.object({
  path: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  fps: z.number().nullable(),
  /** The frame rate as the container declares it (`24000/1001`); null when it declares none. */
  fpsNum: z.number().int().nullable(),
  fpsDen: z.number().int().nullable(),
  durationSeconds: z.number().nullable(),
  /** Frame count when the container declares it; null when it does not. */
  frameCount: z.number().int().nullable(),
  /** Pixel format as the decoder names it (`yuv420p`, `yuv420p10le`, `rgb24`…). */
  pixFmt: z.string().nullable(),
  /** Bits per sample when the decoder reports it. */
  bitDepth: z.number().int().nullable(),
  sizeBytes: z.number().int().nullable(),
  streams: z.array(mediaStreamSchema),
});
export type VideoProbe = z.infer<typeof videoProbeSchema>;
