import type {
  AppSettings,
  DebandStep,
  DenoiseStep,
  GrainStep,
  InterpolateStep,
  JobStep,
  ModelCategory,
  ModelInfo,
  OptionKind,
  OutputSize,
  SharpenStep,
  SpatialStep,
  TemporalStep,
  UpscaleStep,
} from '@contracts';
import type { Facts } from './facts';
import { type RateLimit, rateLimit } from './frame-rate';
import { defaultSize, type SizeLimit, sizeLimit } from './output-size';

/** Tile sizes a user can pick; leaving it out is the backend's own choice. */
export const TILE_SIZES = ['256x256', '512x512', '1024x1024'] as const;

/** The step one kind of option holds in the chain. */
export type OptionStep<K extends OptionKind = OptionKind> = Extract<JobStep, { kind: K }>;

/** The restore fixes in the order the video goes through them, as the legacy bundled step names them. */
const RESTORE_MODES = ['deband', 'temporal', 'denoiseML', 'spatial', 'sharpen', 'grain'] as const;

export function newDeband(): DebandStep {
  return { id: crypto.randomUUID(), kind: 'deband', range: 15, y: 64, cb: 64, cr: 64 };
}

export function newTemporal(): TemporalStep {
  return { id: crypto.randomUUID(), kind: 'temporal', thsad: 400, blockSize: 16 };
}

export function newDenoise(modelId: string, settings: AppSettings): DenoiseStep {
  return {
    id: crypto.randomUUID(),
    kind: 'denoise',
    model: modelId,
    sigma: 15,
    numStreams: settings.hardware.numStreams,
  };
}

export function newSpatial(): SpatialStep {
  return { id: crypto.randomUUID(), kind: 'spatial', sigma: 2, blockSize: 16 };
}

export function newSharpen(): SharpenStep {
  return { id: crypto.randomUUID(), kind: 'sharpen', strength: 0.4 };
}

export function newGrain(): GrainStep {
  return { id: crypto.randomUUID(), kind: 'grain', strength: 4, seed: 1 };
}

export function newUpscale(modelId: string, settings: AppSettings, size: OutputSize): UpscaleStep {
  return {
    id: crypto.randomUUID(),
    kind: 'upscale',
    model: modelId,
    size,
    tiling: settings.processing.tilingByDefault,
    numStreams: settings.hardware.numStreams,
  };
}

export function newInterpolate(modelId: string, settings: AppSettings): InterpolateStep {
  return {
    id: crypto.randomUUID(),
    kind: 'interpolate',
    model: modelId,
    multiplier: 2,
    sceneDetection: settings.processing.sceneDetectionByDefault,
    sceneThreshold: 0.18,
    numStreams: settings.hardware.numStreams,
  };
}

/**
 * The model a new step starts with: the first recommended one that is
 * installed, then one that is installed and says its scale, then any installed
 * one, then the first listed.
 */
export function firstModel(
  catalog: readonly ModelInfo[] | null,
  category: ModelCategory,
): ModelInfo | undefined {
  const ofKind = catalog?.filter((model) => model.category === category) ?? [];

  return (
    ofKind.find((model) => model.recommended && model.installed) ??
    ofKind.find((model) => model.installed && model.scale !== null) ??
    ofKind.find((model) => model.installed) ??
    ofKind[0]
  );
}

/** Why an option has nothing to offer the video on the stage; null while it can be turned on. */
export function refusalOf(kind: OptionKind, before: Facts): SizeLimit | RateLimit | null {
  if (kind === 'upscale') {
    return sizeLimit(before);
  }

  return kind === 'interpolate' ? rateLimit(before) : null;
}

/** What it takes to decide the step an option starts from. */
type Prospect<K extends OptionKind> = (
  catalog: readonly ModelInfo[] | null,
  settings: AppSettings,
  before: Facts,
) => OptionStep<K> | undefined;

/** The step an option starts from, each kind by its own rule; nothing without a model to run it. */
const PROSPECT: { [K in OptionKind]: Prospect<K> } = {
  deband: () => newDeband(),
  temporal: () => newTemporal(),
  denoise: (catalog, settings) => {
    const model = firstModel(catalog, 'restore');

    return model === undefined ? undefined : newDenoise(model.id, settings);
  },
  spatial: () => newSpatial(),
  upscale: (catalog, settings, before) => {
    const model = firstModel(catalog, 'upscale');

    return model === undefined
      ? undefined
      : newUpscale(model.id, settings, defaultSize(before, model.scale));
  },
  sharpen: () => newSharpen(),
  grain: () => newGrain(),
  interpolate: (catalog, settings) => {
    const model = firstModel(catalog, 'interpolate');

    return model === undefined ? undefined : newInterpolate(model.id, settings);
  },
};

/** The step an option starts with when it turns on; nothing while no model can run it. */
export function prospectOf<K extends OptionKind>(
  kind: K,
  catalog: readonly ModelInfo[] | null,
  settings: AppSettings,
  before: Facts,
): OptionStep<K> | undefined {
  return PROSPECT[kind](catalog, settings, before);
}

/** Tiling on with a size, or off — a step never carries a tile size it does not use. */
export function withTiling(step: UpscaleStep, tiling: boolean, tileSize?: string): UpscaleStep {
  const next = { ...step, tiling };

  if (tiling && tileSize !== undefined) {
    next.tileSize = tileSize;
  } else {
    delete next.tileSize;
  }

  return next;
}

/** Whether a step has work in it: any step but the legacy clean-up with every fix off. */
export function hasWork(step: JobStep): boolean {
  return step.kind !== 'restore' || RESTORE_MODES.some((mode) => step[mode].enabled);
}
