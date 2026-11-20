import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);
export type Theme = z.infer<typeof themeSchema>;

export const appSettingsSchema = z.object({
  general: z
    .object({
      theme: themeSchema.default('system'),
      language: z.enum(['en', 'es']).default('en'),
      keepAwake: z.boolean().default(true),
    })
    .default({}),
  hardware: z
    .object({
      numStreams: z.number().int().min(1).max(16).default(4),
      defaultBackend: z.enum(['tensorrt', 'tensorrt-rtx', 'ncnn', 'directml']).default('tensorrt'),
      engineCacheDir: z.string().nullish(),
    })
    .default({}),
  paths: z
    .object({
      /** Runtime root: bin/, plugins/, models/ live here — the backend's ENHANCR_HOME. */
      home: z.string().nullish(),
      pythonEnv: z.string().nullish(),
      ffmpeg: z.string().nullish(),
      vsPipe: z.string().nullish(),
      outputDir: z.string().nullish(),
    })
    .default({}),
  processing: z
    .object({
      fp16ByDefault: z.boolean().default(true),
      tilingByDefault: z.boolean().default(false),
      frameSkipByDefault: z.boolean().default(false),
      sceneDetectionByDefault: z.boolean().default(true),
    })
    .default({}),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const defaultAppSettings: AppSettings = appSettingsSchema.parse({});
