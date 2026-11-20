import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);
export type Theme = z.infer<typeof themeSchema>;

export const appSettingsSchema = z.object({
  general: z.object({
    theme: themeSchema.default('system'),
    language: z.enum(['en', 'es']).default('en'),
    keepAwake: z.boolean().default(true),
  }),
  hardware: z.object({
    numStreams: z.number().int().min(1).max(16).default(4),
    defaultBackend: z.enum(['tensorrt', 'tensorrt-rtx', 'ncnn', 'directml']).default('tensorrt'),
    engineCacheDir: z.string().nullable(),
  }),
  paths: z.object({
    pythonEnv: z.string().nullable(),
    ffmpeg: z.string().nullable(),
    vsPipe: z.string().nullable(),
    outputDir: z.string().nullable(),
  }),
  processing: z.object({
    fp16ByDefault: z.boolean().default(true),
    tilingByDefault: z.boolean().default(false),
    frameSkipByDefault: z.boolean().default(false),
    sceneDetectionByDefault: z.boolean().default(true),
  }),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const defaultAppSettings: AppSettings = appSettingsSchema.parse({});
