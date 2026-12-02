import { z } from 'zod';

/** Hardware and model information the desktop app renders. */

export const gpuVendorSchema = z.enum(['nvidia', 'amd', 'intel', 'apple', 'unknown']);
export type GpuVendor = z.infer<typeof gpuVendorSchema>;

export const gpuInfoSchema = z.object({
  vendor: gpuVendorSchema,
  name: z.string(),
  vramMb: z.number().nullable(),
  driverVersion: z.string().nullable(),
});
export type GpuInfo = z.infer<typeof gpuInfoSchema>;

export const systemInfoSchema = z.object({
  os: z.enum(['windows', 'linux', 'macos']),
  cpuModel: z.string(),
  cpuThreads: z.number().int(),
  ramMb: z.number().nullable(),
  gpus: z.array(gpuInfoSchema),
  pythonEnvPath: z.string().nullable(),
  ffmpegPath: z.string().nullable(),
  vsPipePath: z.string().nullable(),
  /** Directory the user drops ONNX files into; null when the runtime has none. */
  modelsDir: z.string().nullable(),
});
export type SystemInfo = z.infer<typeof systemInfoSchema>;

export const modelCategorySchema = z.enum(['upscale', 'interpolate', 'restore']);
export type ModelCategory = z.infer<typeof modelCategorySchema>;

/** What the catalog recommends a model for; the interface gives each its own words. */
export const modelUseSchema = z.enum([
  'liveAction',
  'animation',
  'anyVideo',
  'colorVideo',
  'compression',
  'monochromeVideo',
]);
export type ModelUse = z.infer<typeof modelUseSchema>;

export const modelInfoSchema = z.object({
  id: z.string(),
  /** The model's own short name, shown beside what it is for (UltraSharpV2, RIFE 4.10); the file name of a model the user added. */
  name: z.string(),
  category: modelCategorySchema,
  /** What the catalog recommends the model for; null when it recommends nothing. */
  use: modelUseSchema.nullable().default(null),
  /** In the short list a new step starts from. */
  recommended: z.boolean().default(false),
  license: z.string(),
  description: z.string(),
  /** Upscale factor when the catalog knows it (2 for a 2× model); null when unknown. */
  scale: z.number().int().nullable(),
  /** A TensorRT engine compiled for this machine's GPU is cached and ready. */
  engineReady: z.boolean().default(false),
  installed: z.boolean().default(false),
  sizeMb: z.number().nullable(),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;
