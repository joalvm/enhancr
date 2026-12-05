import { type InterpolateStep, MAX_FRAME_RATE } from '@contracts';
import type { Facts } from './facts';

/** The factors motion can be multiplied by. */
export const MULTIPLIERS = [2, 3, 4] as const satisfies readonly InterpolateStep['multiplier'][];

type Multiplier = (typeof MULTIPLIERS)[number];

/** Rates are read to three decimals — 29.97 doubled is 59.94 — and that still counts as 60. */
const RATE_SLACK = 0.1;

/** Why smoothing has nothing to offer a clip: it runs at 60 already, or smoothing it could only pass 60. */
export type RateLimit = 'already60' | 'past60';

/** Whether a rate may be multiplied and stay within the cap; null until the rate is known. */
export function rateAllowed(fps: number | null, multiplier: number): boolean | null {
  return fps === null ? null : fps * multiplier <= MAX_FRAME_RATE + RATE_SLACK;
}

/**
 * The factor that makes motion smoothest without passing the cap; null when none does — the clip
 * is there already — or until its rate is known.
 */
export function smoothest(fps: number | null): Multiplier | null {
  // The factors run from smallest to largest, so the last that fits is the smoothest.
  return MULTIPLIERS.reduce<Multiplier | null>(
    (best, multiplier) => (rateAllowed(fps, multiplier) === true ? multiplier : best),
    null,
  );
}

/** Why smoothing has nothing to offer a clip this fast; null while a choice fits, or until its rate is known. */
export function rateLimit(facts: Facts): RateLimit | null {
  const fps = facts.fps;

  if (fps === null) {
    return null;
  }

  if (fps >= MAX_FRAME_RATE - RATE_SLACK) {
    return 'already60';
  }

  return smoothest(fps) === null ? 'past60' : null;
}
