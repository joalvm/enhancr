import type {
  AppSettings,
  JobStep,
  ModelCategory,
  ModelInfo,
  ModelUse,
  RestoreStep,
} from '@contracts';
import type { PresetId } from '../workspace.slice';
import { MULTIPLIERS } from './options';
import { newInterpolate, newRestore, newUpscale } from './steps';

/** What a preset is made from: the models there are, the user's defaults, and the video's rate. */
export type PresetInput = {
  catalog: readonly ModelInfo[] | null;
  settings: AppSettings;
  /** The frame rate of the video on the stage; null before one is read. */
  fps: number | null;
};

/** The facts a preset card shows, as keys under `preset.chip`. */
export type PresetChip = 'clean' | 'x2' | 'x4' | 'fps60' | 'realVideo' | 'cuts' | 'anime';

/** The chips that are figures, set in mono; the rest are words. */
export const FIGURE_CHIPS: ReadonlySet<PresetChip> = new Set(['x2', 'x4', 'fps60']);

export const PRESET_CHIPS: Record<PresetId, readonly PresetChip[]> = {
  vhs: ['clean', 'x2', 'fps60'],
  uhd: ['x4', 'realVideo'],
  smooth: ['fps60', 'cuts'],
  anime: ['clean', 'x2', 'anime'],
};

type Wanted = { category: ModelCategory; use?: ModelUse; scale?: number };

function fits(model: ModelInfo, wanted: Wanted): boolean {
  return (
    model.category === wanted.category &&
    (wanted.use === undefined || model.use === wanted.use) &&
    (wanted.scale === undefined || model.scale === wanted.scale)
  );
}

/** The model a preset asks for, an installed one first; undefined when the catalog has none like it. */
function modelFor(catalog: readonly ModelInfo[] | null, wanted: Wanted): ModelInfo | undefined {
  const like = (catalog ?? []).filter((model) => fits(model, wanted));

  return like.find((model) => model.installed) ?? like[0];
}

/** The smallest multiplier that reaches 60 frames a second from the video's rate; twice when it is not known. */
export function toSixty(fps: number | null): (typeof MULTIPLIERS)[number] {
  return fps === null ? 2 : (MULTIPLIERS.find((multiplier) => fps * multiplier >= 59.9) ?? 4);
}

function cleanup(
  catalog: readonly ModelInfo[] | null,
  change: Partial<RestoreStep>,
): RestoreStep | null {
  const model =
    modelFor(catalog, { category: 'restore', use: 'colorVideo' }) ??
    modelFor(catalog, { category: 'restore' });

  if (model === undefined) {
    return null;
  }

  const step = newRestore(model.id);

  return { ...step, temporal: { ...step.temporal, enabled: true }, ...change };
}

function upscales(input: PresetInput, use: ModelUse, times: 1 | 2): JobStep[] | null {
  const model = modelFor(input.catalog, { category: 'upscale', use, scale: 2 });

  return model === undefined
    ? null
    : Array.from({ length: times }, () => newUpscale(model.id, input.settings));
}

function smoothing(input: PresetInput): JobStep | null {
  const model = modelFor(input.catalog, { category: 'interpolate' });

  if (model === undefined) {
    return null;
  }

  return {
    ...newInterpolate(model.id, input.settings),
    multiplier: toSixty(input.fps),
    sceneDetection: true,
  };
}

function all(parts: readonly (JobStep | readonly JobStep[] | null)[]): JobStep[] | null {
  return parts.some((part) => part === null)
    ? null
    : parts.flatMap((part) => (part === null ? [] : part));
}

const BUILD: Record<PresetId, (input: PresetInput) => JobStep[] | null> = {
  vhs: (input) =>
    all([cleanup(input.catalog, {}), upscales(input, 'liveAction', 1), smoothing(input)]),
  uhd: (input) => {
    const four = modelFor(input.catalog, { category: 'upscale', use: 'liveAction', scale: 4 });

    // Without a 4× model, two 2× passes make the same size.
    return four === undefined
      ? upscales(input, 'liveAction', 2)
      : [newUpscale(four.id, input.settings)];
  },
  smooth: (input) => all([smoothing(input)]),
  anime: (input) => {
    const clean = cleanup(input.catalog, {});
    const debanded =
      clean === null ? null : { ...clean, deband: { ...clean.deband, enabled: true } };

    return all([debanded, upscales(input, 'animation', 1)]);
  },
};

/** The chain a preset sets up, every parameter decided; null when a model it needs is missing. */
export function presetSteps(preset: PresetId, input: PresetInput): JobStep[] | null {
  return BUILD[preset](input);
}
