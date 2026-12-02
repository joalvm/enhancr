/** The everyday range of one setting: what a plain "strength" slider runs through. */
export type Strength = {
  min: number;
  max: number;
  step: number;
};

/** The settings that have a strength a person can feel, and so a slider. */
export type StrengthSetting = 'denoise' | 'sharpen' | 'grain';

const STRENGTH: Record<StrengthSetting, Strength> = {
  // A denoiser is asked about noise up to about 50, so 40 is already heavy; past it is an
  // expert's call, left to the advanced settings, which keep the contract's whole range.
  denoise: { min: 1, max: 40, step: 1 },
  sharpen: { min: 0, max: 1, step: 0.05 },
  grain: { min: 0, max: 20, step: 1 },
};

/** How far the strength slider of one setting reaches. */
export function strengthOf(setting: StrengthSetting): Strength {
  return STRENGTH[setting];
}

/**
 * What the slider holds for a value. One the advanced settings put beyond the
 * slider's range sits at the nearest end: the value itself is never touched.
 */
export function onScale(value: number, strength: Strength): number {
  return Math.min(strength.max, Math.max(strength.min, value));
}
