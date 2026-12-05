import type {
  AppSettings,
  InterpolateStep,
  JobStep,
  JobStepKind,
  ModelCategory,
  ModelInfo,
  OutputSize,
  RestoreStep,
  UpscaleStep,
} from '@contracts';
import type { Facts } from './facts';
import { defaultSize } from './output-size';

/** Tile sizes a user can pick; leaving it out is the backend's own choice. */
export const TILE_SIZES = ['256x256', '512x512', '1024x1024'] as const;

/** The restore modes in the order the video goes through them. */
const RESTORE_MODES = [
  'deband',
  'temporal',
  'denoiseML',
  'spatial',
  'sharpen',
  'grain',
  'faces',
] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

/** The steps a chain can hold, as the Add-step menu lists them. */
export const KINDS: readonly JobStepKind[] = ['restore', 'upscale', 'interpolate'];

export function newRestore(denoiser: string): RestoreStep {
  return {
    id: crypto.randomUUID(),
    kind: 'restore',
    model: denoiser,
    numStreams: 4,
    deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
    temporal: { enabled: false, thsad: 400, blockSize: 16 },
    denoiseML: { enabled: true, sigma: 15 },
    spatial: { enabled: false, sigma: 2, blockSize: 16 },
    sharpen: { enabled: false, strength: 0.4 },
    grain: { enabled: false, strength: 4, seed: 1 },
    faces: { enabled: false, fidelity: 0.5, maxFaces: 4 },
  };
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

/** Every step runs a model, so a kind can be added once the catalog lists one for it. */
export function availableKinds(catalog: readonly ModelInfo[] | null): JobStepKind[] {
  return KINDS.filter((kind) => firstModel(catalog, kind) !== undefined);
}

function requiredModel(catalog: readonly ModelInfo[] | null, category: ModelCategory): ModelInfo {
  const model = firstModel(catalog, category);

  if (model === undefined) {
    throw new Error(`No ${category} model in the catalog`);
  }

  return model;
}

const NEW_STEP: Record<
  JobStepKind,
  (catalog: readonly ModelInfo[] | null, settings: AppSettings, before: Facts) => JobStep
> = {
  restore: (catalog) => newRestore(requiredModel(catalog, 'restore').id),
  upscale: (catalog, settings, before) => {
    const model = requiredModel(catalog, 'upscale');

    return newUpscale(model.id, settings, defaultSize(before, model.scale));
  },
  interpolate: (catalog, settings) =>
    newInterpolate(requiredModel(catalog, 'interpolate').id, settings),
};

/**
 * A step as the Add-step menu creates it: every parameter already decided. An
 * upscale asks for the size its model makes of the clip it is added to.
 */
export function newStep(
  kind: JobStepKind,
  catalog: readonly ModelInfo[] | null,
  settings: AppSettings,
  before: Facts,
): JobStep {
  return NEW_STEP[kind](catalog, settings, before);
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

/** The same step with one restore mode changed; a step of another kind comes back as it went in. */
export function withMode<M extends RestoreMode>(
  step: JobStep,
  mode: M,
  change: Partial<RestoreStep[M]>,
): JobStep {
  return step.kind === 'restore' ? { ...step, [mode]: { ...step[mode], ...change } } : step;
}

/** Whether a step has work in it: any step but a clean-up with every fix off. */
export function hasWork(step: JobStep): boolean {
  return step.kind !== 'restore' || RESTORE_MODES.some((mode) => step[mode].enabled);
}

/** The steps that run: the chain without the ones switched off. */
export function onSteps(steps: readonly JobStep[], off: readonly string[]): JobStep[] {
  return steps.filter((step) => !off.includes(step.id));
}

/** The list with one step moved one place; the same list when it cannot move. */
export function moveStep(steps: readonly JobStep[], id: string, offset: -1 | 1): JobStep[] {
  const from = steps.findIndex((step) => step.id === id);
  const to = from + offset;
  const moving = steps[from];
  const neighbour = steps[to];

  if (moving === undefined || neighbour === undefined) {
    return [...steps];
  }

  const next = [...steps];
  next[from] = neighbour;
  next[to] = moving;

  return next;
}
