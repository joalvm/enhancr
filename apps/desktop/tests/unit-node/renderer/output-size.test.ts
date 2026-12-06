import { createI18n } from '@i18n';
import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import {
  defaultSize,
  sizeAllowed,
  sizeLimit,
  sizeOf,
  sizeOptions,
  sizesOffered,
} from '../../../src/renderer/features/workspace/lib/output-size';

const ES = createI18n('es');

const HD: Facts = { width: 1920, height: 1080, fps: 24, frames: 1440 };
const UHD: Facts = { width: 3840, height: 2160, fps: 24, frames: 1440 };

describe('the sizes a video may be enlarged to', () => {
  it('are the standard ones at least a fifth larger than the video, smallest first', () => {
    expect(sizesOffered(1920, 1080)).toEqual([1440, 2160]);
    expect(sizesOffered(1280, 720)).toEqual([1080, 1440, 2160]);
    expect(sizesOffered(854, 480)).toEqual([720, 1080, 1440, 2160]);
  });

  it('go by the short side, whichever way round the video is', () => {
    expect(sizesOffered(1080, 1920)).toEqual([1440, 2160]);
  });

  it('are none for a video already at 4K, and for one just under it', () => {
    expect(sizesOffered(3840, 2160)).toEqual([]);
    expect(sizesOffered(3200, 2000)).toEqual([]);
  });

  it('leave out a size that is barely larger than the video', () => {
    expect(sizesOffered(2400, 1350)).toEqual([2160]);
  });

  it('are not known until the video has been read', () => {
    expect(sizesOffered(null, 1080)).toBeNull();
    expect(sizesOffered(1920, null)).toBeNull();
  });
});

describe('the picture at a standard size', () => {
  it('keeps the shape of the video, with both sides even', () => {
    expect(sizeOf(1920, 1080, 1440)).toEqual({ width: 2560, height: 1440 });
    expect(sizeOf(854, 480, 1080)).toEqual({ width: 1922, height: 1080 });
    expect(sizeOf(853, 480, 1080)).toEqual({ width: 1920, height: 1080 });
  });

  it('turns with the video', () => {
    expect(sizeOf(1080, 1920, 1440)).toEqual({ width: 1440, height: 2560 });
  });

  it('is not known until the video has been read', () => {
    expect(sizeOf(null, 1080, 2160)).toBeNull();
  });
});

describe('whether a size may be asked of a video', () => {
  it('follows the list, and is anything for a video not read yet', () => {
    expect(sizeAllowed(1920, 1080, 2160)).toBe(true);
    expect(sizeAllowed(1920, 1080, 1080)).toBe(false);
    expect(sizeAllowed(1920, 1080, 720)).toBe(false);
    expect(sizeAllowed(null, 1080, 720)).toBeNull();
  });
});

describe('the size a new upscale asks for', () => {
  it('is what its model makes of the video, at the nearest standard size', () => {
    expect(defaultSize(HD, 2)).toBe(2160);
    expect(defaultSize({ ...HD, width: 1280, height: 720 }, 2)).toBe(1440);
    expect(defaultSize({ ...HD, width: 854, height: 480 }, 2)).toBe(1080);
    expect(defaultSize({ ...HD, width: 2400, height: 1350 }, 2)).toBe(2160);
  });

  it('never passes what the video allows, whatever the model', () => {
    expect(defaultSize(HD, 4)).toBe(2160);
    expect(defaultSize({ ...HD, width: 1280, height: 720 }, 4)).toBe(2160);
  });

  it('is the smallest one offered when the model does not say its factor', () => {
    expect(defaultSize({ ...HD, width: 1280, height: 720 }, null)).toBe(1080);
  });

  it('is 4K without a video to measure, or with one that has nothing to offer', () => {
    expect(defaultSize(NO_FACTS, 2)).toBe(2160);
    expect(defaultSize(UHD, 2)).toBe(2160);
  });
});

describe('why an upscale has nothing to offer a video', () => {
  it('is that the video is already at 4K, or that enlarging it could only pass 4K', () => {
    expect(sizeLimit(UHD)).toBe('already4k');
    expect(sizeLimit({ ...UHD, width: 3200, height: 2000 })).toBe('past4k');
  });

  it('is nothing for a video that can be enlarged, or before one is read', () => {
    expect(sizeLimit(HD)).toBeNull();
    expect(sizeLimit(NO_FACTS)).toBeNull();
  });
});

describe('the sizes an upscale step offers', () => {
  it('are the four standard ones, with the picture each gives under its name', () => {
    const options = sizeOptions(HD, undefined, ES);

    expect(options.map((option) => option.value)).toEqual(['720', '1080', '1440', '2160']);
    expect(options.map((option) => option.label)).toEqual(['720p', '1080p', '2K', '4K']);
    expect(options.slice(2).map((option) => option.hint)).toEqual(['2560×1440', '3840×2160']);
  });

  it('block the ones the video does not allow, each with its reason', () => {
    const options = sizeOptions(HD, undefined, ES);

    expect(options.map((option) => option.disabled)).toEqual([true, true, false, false]);
    expect(options[0]?.hint).toBe(ES.t('workspace:upscale.sizeTooSmall'));
    expect(options[1]?.hint).toBe(ES.t('workspace:upscale.sizeTooSmall'));
  });

  it('names the size that is barely larger than the video', () => {
    const options = sizeOptions({ ...HD, width: 2400, height: 1350 }, undefined, ES);

    expect(options[2]).toMatchObject({
      disabled: true,
      hint: ES.t('workspace:upscale.sizeTooClose'),
    });
  });

  it('keep the size a step already has choosable, even when the video no longer allows it', () => {
    const options = sizeOptions(UHD, 2160, ES);

    expect(options.map((option) => option.disabled)).toEqual([true, true, true, false]);
  });

  it('block nothing before the video has been read', () => {
    expect(sizeOptions(NO_FACTS, undefined, ES).every((option) => !option.disabled)).toBe(true);
  });
});
