import { OUTPUT_SIZES, type OutputSize } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import type { SelectOption } from '@ui';
import { dimensionsOf, type Facts } from './facts';

const DEFAULT_I18N = createI18n('en');

/** The largest size there is — what an upscale asks for when the video gives no reason to pick another. */
const LARGEST: OutputSize = 2160;

/** Why an upscale has nothing to offer a video: it is at 4K already, or enlarging it could only pass 4K. */
export type SizeLimit = 'already4k' | 'past4k';

function shortSide(width: number | null, height: number | null): number | null {
  return width === null || height === null ? null : Math.min(width, height);
}

/** The standard sizes worth asking of a picture this size, smallest first; null until it is known. */
export function sizesOffered(width: number | null, height: number | null): OutputSize[] | null {
  const short = shortSide(width, height);

  if (short === null) {
    return null;
  }

  // Only what makes the short side at least a fifth longer is worth asking; in whole numbers, so
  // a size exactly a fifth larger is not lost to rounding.
  return OUTPUT_SIZES.filter((size) => size * 5 >= short * 6);
}

/** Where a picture ends at a standard size: its short side exactly that, the long one in proportion and even. */
export function sizeOf(
  width: number | null,
  height: number | null,
  size: OutputSize,
): { width: number; height: number } | null {
  if (width === null || height === null) {
    return null;
  }

  const short = Math.min(width, height);
  const long = 2 * Math.round((Math.max(width, height) * size) / short / 2);
  const landscape = width >= height;

  return landscape ? { width: long, height: size } : { width: size, height: long };
}

/** Whether a standard size may be asked of a picture this size; null until it is known. */
export function sizeAllowed(
  width: number | null,
  height: number | null,
  size: OutputSize,
): boolean | null {
  const offered = sizesOffered(width, height);

  return offered === null ? null : offered.includes(size);
}

/** How far the model's own factor may fall short of a size and still be trusted to reach it in one go. */
const PASS_SLACK = 1.05;

/** How many times a model runs to take a picture to a size: once when its factor is enough, twice when it is not. */
export function passes(
  width: number | null,
  height: number | null,
  scale: number | null,
  size: OutputSize,
): 1 | 2 | null {
  const short = shortSide(width, height);

  if (short === null || scale === null) {
    return null;
  }

  return size <= short * scale * PASS_SLACK ? 1 : 2;
}

/** The size a new upscale asks for: what its model's own factor makes, at the nearest size the video allows. */
export function defaultSize(before: Facts, scale: number | null): OutputSize {
  const offered = sizesOffered(before.width, before.height) ?? [];
  const short = shortSide(before.width, before.height);

  if (offered.length === 0) {
    return LARGEST;
  }

  if (scale === null || short === null) {
    return offered[0] ?? LARGEST;
  }

  const own = short * scale;

  return offered.reduce((best, size) =>
    Math.abs(size - own) < Math.abs(best - own) ? size : best,
  );
}

/** Why a size cannot be asked of this picture — it is no larger, or barely. */
function refusal(size: OutputSize, before: Facts, i18n: I18nInstance): string | null {
  const short = shortSide(before.width, before.height);

  if (short === null || sizeAllowed(before.width, before.height, size) !== false) {
    return null;
  }

  return i18n.t(
    size <= short ? 'workspace:upscale.sizeTooSmall' : 'workspace:upscale.sizeTooClose',
  );
}

/** What is said under a size: why it is refused, or else the picture it gives — nothing before the video is read. */
function saidUnder(size: OutputSize, before: Facts, i18n: I18nInstance): string | null {
  const picture = sizeOf(before.width, before.height, size);

  return refusal(size, before, i18n) ?? (picture === null ? null : dimensionsOf(picture));
}

/** The sizes a step can be set to, each by its name and with the picture it gives; a refused one says why. */
export function sizeOptions(
  before: Facts,
  current: OutputSize | undefined,
  i18n: I18nInstance = DEFAULT_I18N,
): SelectOption[] {
  const { width, height } = before;

  return OUTPUT_SIZES.map((size) => {
    const allowed = sizeAllowed(width, height, size);
    const said = saidUnder(size, before, i18n);

    return {
      value: String(size),
      label: i18n.t(`workspace:upscale.sizes.${size}`),
      ...(said === null ? {} : { hint: said }),
      disabled: allowed === false && size !== current,
    };
  });
}

/** Why an upscale has nothing to offer a video; null while a size can be asked, or until the video is read. */
export function sizeLimit(facts: Facts): SizeLimit | null {
  const { width, height } = facts;
  const short = shortSide(width, height);
  const offered = sizesOffered(width, height);

  if (short === null || offered === null || offered.length > 0) {
    return null;
  }

  return short >= LARGEST ? 'already4k' : 'past4k';
}
