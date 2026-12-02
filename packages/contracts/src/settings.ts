import { z } from 'zod';

/**
 * User preferences. Only settings that change behaviour live here: a switch
 * that nothing reads is a lie in the UI.
 */
export const appSettingsSchema = z.object({
  hardware: z
    .object({
      /** Concurrent inference streams a new step starts with. */
      numStreams: z.number().int().min(1).max(16).default(4),
    })
    .default({}),
  paths: z
    .object({
      /** Runtime root (bin/, plugins/, models/, engines/) — the backend's ENHANCR_HOME. Empty → the bundled one. */
      home: z.string().nullish(),
      /** Interpreter that runs the backend package. Empty → the bundled one. */
      pythonEnv: z.string().nullish(),
      /** Where finished renders land. Empty → the app's output folder in Documents. */
      outputDir: z.string().nullish(),
    })
    .default({}),
  processing: z
    .object({
      /** New upscale steps start with tiling on. */
      tilingByDefault: z.boolean().default(false),
      /** New interpolation steps start with scene detection on. */
      sceneDetectionByDefault: z.boolean().default(true),
    })
    .default({}),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const defaultAppSettings: AppSettings = appSettingsSchema.parse({});
