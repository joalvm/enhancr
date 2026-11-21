import { z } from 'zod';

/** Metadata the builder preview shows for the loaded source video. */
export const videoProbeSchema = z.object({
  path: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  fps: z.number().nullable(),
  durationSeconds: z.number().nullable(),
  codec: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
});
export type VideoProbe = z.infer<typeof videoProbeSchema>;
