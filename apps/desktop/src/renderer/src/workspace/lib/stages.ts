import type { JobStep, ModelInfo, VideoProbe } from '@contracts';
import { formatRate, framesOf } from '../../media/format';

/** What a clip is at one point of the chain; null is "not known", never a guess. */
export type Facts = {
  width: number | null;
  height: number | null;
  fps: number | null;
  frames: number | null;
};

/** No clip to describe yet. */
export const NO_FACTS: Facts = { width: null, height: null, fps: null, frames: null };

export function sourceFacts(probe: VideoProbe | null): Facts {
  if (probe === null) {
    return NO_FACTS;
  }

  return { width: probe.width, height: probe.height, fps: probe.fps, frames: framesOf(probe) };
}

/** The clip as it leaves one step. A step that does not touch a fact passes it through. */
export function after(step: JobStep, input: Facts, model: ModelInfo | undefined): Facts {
  if (step.kind === 'upscale') {
    const scale = model?.scale ?? null;

    return {
      ...input,
      width: scale !== null && input.width !== null ? input.width * scale : null,
      height: scale !== null && input.height !== null ? input.height * scale : null,
    };
  }

  if (step.kind === 'interpolate') {
    return {
      ...input,
      fps: input.fps !== null ? input.fps * step.multiplier : null,
      frames: input.frames !== null ? input.frames * step.multiplier : null,
    };
  }

  return input;
}

/** The source and what leaves every step, in order — the chain as the video will live it. */
export function stages(
  probe: VideoProbe | null,
  steps: readonly JobStep[],
  catalog: readonly ModelInfo[] | null,
): Facts[] {
  const seen: Facts[] = [sourceFacts(probe)];

  for (const step of steps) {
    const model = catalog?.find((entry) => entry.id === ('model' in step ? step.model : null));
    seen.push(after(step, seen.at(-1) ?? NO_FACTS, model));
  }

  return seen;
}

/** A picture's width and height as one writes them — `854×480`; not known without both. */
export function dimensionsOf(facts: Facts): string | null {
  if (facts.width === null || facts.height === null) {
    return null;
  }

  return `${String(facts.width)}×${String(facts.height)}`;
}

type FactGroup = {
  known: (facts: Facts) => boolean;
  same: (before: Facts, after: Facts) => boolean;
  text: (facts: Facts) => string | null;
};

const GROUPS: readonly FactGroup[] = [
  {
    known: (facts) => facts.width !== null && facts.height !== null,
    same: (before, after) => before.width === after.width && before.height === after.height,
    text: dimensionsOf,
  },
  {
    known: (facts) => facts.fps !== null,
    same: (before, after) => before.fps === after.fps,
    text: (facts) => (facts.fps !== null ? `${formatRate(facts.fps)} fps` : null),
  },
  {
    known: (facts) => facts.frames !== null,
    same: (before, after) => before.frames === after.frames,
    text: (facts) => (facts.frames !== null ? `${facts.frames.toLocaleString()} frames` : null),
  },
];

/** `854×480 · 24 fps · 1,422 frames`. What is not known reads as `unknown`, or is left out. */
export function formatFacts(facts: Facts, unknown = ''): string {
  const parts = GROUPS.map((group) => (group.known(facts) ? group.text(facts) : null) ?? unknown);

  return parts.filter((part) => part !== '').join(' · ') || unknown;
}

/** Whether anything at all is known about the clip. */
export function knownFacts(facts: Facts): boolean {
  return GROUPS.some((group) => group.known(facts));
}

/** What one stage changes about the clip — only facts it knows and that differ from the stage before. */
export function changedFacts(before: Facts, after: Facts): string | null {
  const changed = GROUPS.filter((group) => group.known(after) && !group.same(before, after));

  if (changed.length === 0) {
    return null;
  }

  return changed.map((group) => group.text(after)).join(' · ');
}
