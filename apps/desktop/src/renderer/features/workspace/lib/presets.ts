import type { AppSettings, JobStep, ModelCategory, ModelInfo, ModelUse } from '@contracts';
import type { PresetId } from '../workspace.slice';
import type { Facts } from './facts';
import { type RateLimit, rateLimit, smoothest } from './frame-rate';
import { defaultSize, type SizeLimit, sizeLimit, sizesOffered } from './output-size';
import { newDeband, newDenoise, newInterpolate, newTemporal, newUpscale } from './steps';

/** What a preset is made from: the models there are, the user's defaults, and the video as it is. */
export type PresetInput = {
  catalog: readonly ModelInfo[] | null;
  settings: AppSettings;
  /** The video on the stage; nothing known until one is read. */
  facts: Facts;
};

/** What keeps a preset from being loaded: no video to set it up for, a model it needs, or the video's own size or speed. */
export type PresetBlock = 'needsVideo' | 'needsModel' | SizeLimit | RateLimit;

/** One thing a preset does to the video; nothing at all when this video has no use for it. */
type Part = (input: PresetInput) => JobStep[] | PresetBlock;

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

/** Calms flicker, cleans the noise, and — for old tapes — smooths the banding; refused while there is no clean-up model. */
function cleaned(deband: boolean): Part {
  return ({ catalog, settings }) => {
    const model =
      modelFor(catalog, { category: 'restore', use: 'colorVideo' }) ??
      modelFor(catalog, { category: 'restore' });

    if (model === undefined) {
      return 'needsModel';
    }

    const fixes: JobStep[] = deband ? [newDeband(), newTemporal()] : [newTemporal()];

    return [...fixes, newDenoise(model.id, settings)];
  };
}

/** Enlarges to the size a model of this kind makes of the video; nothing when the video has no size to offer. */
function enlarged(use: ModelUse): Part {
  return (input) => {
    const model = modelFor(input.catalog, { category: 'upscale', use });
    const { width, height } = input.facts;

    if (model === undefined) {
      return 'needsModel';
    }

    if (width === null || height === null) {
      return 'needsVideo';
    }

    const offered = sizesOffered(width, height) ?? [];

    return offered.length === 0
      ? []
      : [newUpscale(model.id, input.settings, defaultSize(input.facts, model.scale))];
  };
}

/** Enlarges to 4K, with the model that needs the fewest passes. */
function fourK(input: PresetInput): JobStep[] | PresetBlock {
  const live = { category: 'upscale', use: 'liveAction' } as const;
  const model =
    modelFor(input.catalog, { ...live, scale: 4 }) ??
    modelFor(input.catalog, live) ??
    modelFor(input.catalog, { category: 'upscale' });
  const { width, height } = input.facts;

  if (model === undefined) {
    return 'needsModel';
  }

  if (width === null || height === null) {
    return 'needsVideo';
  }

  const limit = sizeLimit(input.facts);

  return limit === null ? [newUpscale(model.id, input.settings, 2160)] : limit;
}

/** Brings motion as near 60 frames a second as a whole factor can; nothing when the video is there already. */
function smoothed(input: PresetInput): JobStep[] | PresetBlock {
  const model = modelFor(input.catalog, { category: 'interpolate' });
  const fps = input.facts.fps;

  if (model === undefined) {
    return 'needsModel';
  }

  if (fps === null) {
    return 'needsVideo';
  }

  const factor = smoothest(fps);

  return factor === null
    ? []
    : [{ ...newInterpolate(model.id, input.settings), multiplier: factor, sceneDetection: true }];
}

/** Makes the motion smoother on its own; refused when no factor can make this video any smoother. */
function smoother(input: PresetInput): JobStep[] | PresetBlock {
  const made = smoothed(input);

  if (typeof made === 'string') {
    return made;
  }

  if (made.length === 0) {
    return rateLimit(input.facts) ?? 'needsVideo';
  }

  return made;
}

/** A preset made of parts that each stand or fall for this video; refused as soon as one of them is. */
function joined(parts: readonly Part[]): Part {
  return (input) => {
    const steps: JobStep[] = [];

    for (const part of parts) {
      const made = part(input);

      if (typeof made === 'string') {
        return made;
      }

      steps.push(...made);
    }

    return steps;
  };
}

const BUILD: Record<PresetId, Part> = {
  vhs: joined([cleaned(false), enlarged('liveAction'), smoothed]),
  uhd: fourK,
  smooth: smoother,
  anime: joined([cleaned(true), enlarged('animation')]),
};

/** Why a preset cannot be loaded; null when it can. */
export function presetBlock(preset: PresetId, input: PresetInput): PresetBlock | null {
  const made = BUILD[preset](input);

  return typeof made === 'string' ? made : null;
}

/** The steps a preset loads into the chain, every parameter decided; null when it cannot be loaded. */
export function presetSteps(preset: PresetId, input: PresetInput): JobStep[] | null {
  const made = BUILD[preset](input);

  return typeof made === 'string' ? null : made;
}
