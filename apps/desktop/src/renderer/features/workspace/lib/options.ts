import type { InterpolateStep, OutputSettings, RestoreStep } from '@contracts';
import { createI18n, formatInteger, type I18nInstance, type Locale } from '@i18n';
import type { SelectOption } from '@ui';

const DEFAULT_I18N = createI18n('en');

const CONTAINERS = ['mkv', 'mp4', 'webm'] as const satisfies readonly OutputSettings['container'][];
const CODECS = [
  'auto',
  'hevc',
  'h264',
  'av1',
] as const satisfies readonly OutputSettings['videoCodec'][];
export const MULTIPLIERS = [2, 3, 4] as const satisfies readonly InterpolateStep['multiplier'][];
const BLOCK_SIZES = [8, 16, 32] as const satisfies readonly RestoreStep['temporal']['blockSize'][];

/** The range of a setting as menu choices, each said in the interface's own words. */
function options<T extends string | number>(
  values: readonly T[],
  said: (value: T) => SelectOption,
): SelectOption[] {
  return values.map((value) => said(value));
}

export function containerOptions(i18n: I18nInstance = DEFAULT_I18N): SelectOption[] {
  return options(CONTAINERS, (value) => ({
    value,
    label: i18n.t(`workspace:result.formats.${value}`),
    hint: i18n.t(`workspace:result.formatHint.${value}`),
  }));
}

export function codecOptions(i18n: I18nInstance = DEFAULT_I18N): SelectOption[] {
  return options(CODECS, (value) => ({
    value,
    label: i18n.t(`workspace:result.codecs.${value}`),
    hint: i18n.t(`workspace:result.codecHint.${value}`),
  }));
}

export const BLOCK_SIZE_OPTIONS = options(BLOCK_SIZES, (value) => ({
  value: String(value),
  label: String(value),
}));

/** How much smoother motion can get; each choice says, in whole frames, what it gives this video. */
export function smoothnessOptions(
  fps: number | null,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): SelectOption[] {
  return MULTIPLIERS.map((multiplier) => ({
    value: String(multiplier),
    label:
      fps === null
        ? i18n.t('workspace:interpolate.framesNoFps', { multiplier })
        : i18n.t('workspace:interpolate.framesWithFps', {
            multiplier,
            rate: formatInteger(Math.round(fps * multiplier), locale),
          }),
  }));
}

/** Turns what a menu hands back — a string — into the value the contract expects. */
export function memberOf<T extends string | number>(
  values: readonly T[],
  value: string,
): T | undefined {
  return values.find((candidate) => String(candidate) === value);
}

export function containerOf(value: string): OutputSettings['container'] {
  return memberOf(CONTAINERS, value) ?? 'mkv';
}

export function codecOf(value: string): OutputSettings['videoCodec'] {
  return memberOf(CODECS, value) ?? 'auto';
}

export function multiplierOf(value: string): InterpolateStep['multiplier'] {
  return memberOf(MULTIPLIERS, value) ?? 2;
}

export function blockSizeOf(value: string): RestoreStep['temporal']['blockSize'] {
  return memberOf(BLOCK_SIZES, value) ?? 16;
}
