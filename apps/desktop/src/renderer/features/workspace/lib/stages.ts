import type { JobStep, ModelInfo, VideoProbe } from '@contracts';
import { createI18n, formatFrameRate, formatInteger, type I18nInstance, type Locale } from '@i18n';
import { framesOf } from '../../../media/format';

const DEFAULT_I18N = createI18n('en');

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

function multiply(value: number | null, factor: number | null): number | null {
  return value !== null && factor !== null ? value * factor : null;
}

/** The clip as it leaves one step. A step that does not touch a fact passes it through. */
export function after(step: JobStep, input: Facts, model: ModelInfo | undefined): Facts {
  if (step.kind === 'upscale') {
    const scale = model?.scale ?? null;

    return {
      ...input,
      width: multiply(input.width, scale),
      height: multiply(input.height, scale),
    };
  }

  if (step.kind === 'interpolate') {
    return {
      ...input,
      fps: multiply(input.fps, step.multiplier),
      frames: multiply(input.frames, step.multiplier),
    };
  }

  return input;
}

/**
 * The source and what leaves every step, in order — the chain as the video
 * will live it. A step switched off hands on what it was given.
 */
export function stages(
  probe: VideoProbe | null,
  steps: readonly JobStep[],
  catalog: readonly ModelInfo[] | null,
  off: readonly string[] = [],
): Facts[] {
  const seen: Facts[] = [sourceFacts(probe)];

  for (const step of steps) {
    const before = seen.at(-1) ?? NO_FACTS;
    const model = catalog?.find((entry) => entry.id === ('model' in step ? step.model : null));
    seen.push(off.includes(step.id) ? before : after(step, before, model));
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
  text: (facts: Facts, i18n: I18nInstance, locale: Locale) => string | null;
};

const GROUPS: readonly FactGroup[] = [
  {
    known: (facts) => facts.width !== null && facts.height !== null,
    same: (before, after) => before.width === after.width && before.height === after.height,
    text: (facts) => dimensionsOf(facts),
  },
  {
    known: (facts) => facts.fps !== null,
    same: (before, after) => before.fps === after.fps,
    text: (facts, i18n, locale) =>
      facts.fps !== null
        ? i18n.t('workspace:facts.fps', { rate: formatFrameRate(facts.fps, locale) })
        : null,
  },
  {
    known: (facts) => facts.frames !== null,
    same: (before, after) => before.frames === after.frames,
    text: (facts, i18n, locale) =>
      facts.frames !== null
        ? i18n.t('workspace:facts.frames', { count: formatInteger(facts.frames, locale) })
        : null,
  },
];

/** `854×480 · 24 fps · 1,422 frames`. What is not known reads as `unknown`, or is left out. */
export function formatFacts(
  facts: Facts,
  unknown = '',
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string {
  const parts = GROUPS.map(
    (group) => (group.known(facts) ? group.text(facts, i18n, locale) : null) ?? unknown,
  );

  return parts.filter((part) => part !== '').join(' · ') || unknown;
}

/** Whether anything at all is known about the clip. */
export function knownFacts(facts: Facts): boolean {
  return GROUPS.some((group) => group.known(facts));
}

/** What one stage changes about the clip — only facts it knows and that differ from the stage before. */
export function changedFacts(
  before: Facts,
  after: Facts,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string | null {
  const changed = GROUPS.filter((group) => group.known(after) && !group.same(before, after));

  if (changed.length === 0) {
    return null;
  }

  return changed.map((group) => group.text(after, i18n, locale)).join(' · ');
}
