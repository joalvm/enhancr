import { describe, expect, it } from 'vitest';
import { type Facts, NO_FACTS } from '../../../src/renderer/features/workspace/lib/facts';
import {
  MULTIPLIERS,
  rateAllowed,
  rateLimit,
  smoothest,
} from '../../../src/renderer/features/workspace/lib/frame-rate';

const HD: Facts = { width: 1920, height: 1080, fps: 24, frames: 1440 };

describe('whether a frame rate may be multiplied', () => {
  it('keeps the result at 60 frames a second or fewer', () => {
    expect(rateAllowed(30, 2)).toBe(true);
    expect(rateAllowed(29.97, 2)).toBe(true);
    expect(rateAllowed(15, 4)).toBe(true);
    expect(rateAllowed(24, 3)).toBe(false);
    expect(rateAllowed(50, 2)).toBe(false);
    expect(rateAllowed(60, 2)).toBe(false);
  });

  it('is not known until the video has been read', () => {
    expect(rateAllowed(null, 4)).toBeNull();
  });
});

describe('the factor that makes motion smoothest', () => {
  it('is the largest that stays within 60 frames a second', () => {
    expect(smoothest(30)).toBe(2);
    expect(smoothest(23.976)).toBe(2);
    expect(smoothest(20)).toBe(3);
    expect(smoothest(15)).toBe(4);
  });

  it('is none for a video already at 60, and before one is read', () => {
    expect(smoothest(60)).toBeNull();
    expect(smoothest(null)).toBeNull();
  });
});

describe('why smoothing has nothing to offer a video', () => {
  it('is that it already runs at 60, or that smoothing it could only pass 60', () => {
    expect(rateLimit({ ...HD, fps: 60 })).toBe('already60');
    expect(rateLimit({ ...HD, fps: 59.94 })).toBe('already60');
    expect(rateLimit({ ...HD, fps: 50 })).toBe('past60');
  });

  it('is nothing while a choice stays within 60, or before the video is read', () => {
    expect(rateLimit(HD)).toBeNull();
    expect(rateLimit({ ...HD, fps: 30 })).toBeNull();
    expect(rateLimit(NO_FACTS)).toBeNull();
  });
});

describe('the factors motion can be multiplied by', () => {
  it('are two, three and four, from smallest to largest', () => {
    expect(MULTIPLIERS).toEqual([2, 3, 4]);
  });
});
