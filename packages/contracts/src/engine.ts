import { z } from 'zod';

/**
 * Inference engines and model catalog.
 *
 * `backend` describes the runtime that executes a model (TensorRT, NCNN, ...).
 * `model` describes a trained network that runs on one or more backends.
 */

export const backendSchema = z.enum(['tensorrt', 'tensorrt-rtx', 'ncnn', 'directml', 'pytorch']);
export type Backend = z.infer<typeof backendSchema>;

export const gpuVendorSchema = z.enum(['nvidia', 'amd', 'intel', 'apple', 'unknown']);
export type GpuVendor = z.infer<typeof gpuVendorSchema>;

export const gpuInfoSchema = z.object({
  vendor: gpuVendorSchema,
  name: z.string(),
  vramMb: z.number().nullable(),
  driverVersion: z.string().nullable(),
  backends: z.array(backendSchema),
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
});
export type SystemInfo = z.infer<typeof systemInfoSchema>;

export const modelCategorySchema = z.enum(['upscale', 'interpolate', 'restore']);
export type ModelCategory = z.infer<typeof modelCategorySchema>;

export const modelInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  architecture: z.string(),
  category: modelCategorySchema,
  license: z.string(),
  description: z.string(),
  backends: z.array(backendSchema),
  recommendedFor: z.array(z.enum(['anime', 'photo', 'general'])),
  installed: z.boolean().default(false),
  sizeMb: z.number().nullable(),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;
