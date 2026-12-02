import type { InterpolateStep, OutputSettings, RestoreStep } from '@contracts';
import { msg } from '../../app/messages';
import type { SelectOption } from '../../components/ui/lib/select-groups';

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

/** A choice by its name and by the sentence that says what it is for. */
function named<T extends string>(
  names: Record<T, string>,
  hints: Record<T, string>,
): (value: T) => SelectOption {
  return (value) => ({ value: value, label: names[value], hint: hints[value] });
}

export const CONTAINER_OPTIONS = options(
  CONTAINERS,
  named(msg.result.formats, msg.result.formatHint),
);
export const CODEC_OPTIONS = options(CODECS, named(msg.result.codecs, msg.result.codecHint));
export const BLOCK_SIZE_OPTIONS = options(BLOCK_SIZES, (value) => ({
  value: String(value),
  label: String(value),
}));

/** How much smoother motion can get; each choice says what it gives this video. */
export function smoothnessOptions(fps: number | null): SelectOption[] {
  return MULTIPLIERS.map((multiplier) => ({
    value: String(multiplier),
    label: msg.interpolate.frames(multiplier, fps),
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
