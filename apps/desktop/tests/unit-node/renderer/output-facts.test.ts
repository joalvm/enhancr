import type { OutputSettings } from '@contracts';
import { describe, expect, it } from 'vitest';
import { changeOf } from '../../../src/renderer/features/workspace/lib/change';
import {
  minutesEstimate,
  sizeEstimate,
} from '../../../src/renderer/features/workspace/lib/estimate';
import {
  folderTrail,
  outputFacts,
  shownCodec,
} from '../../../src/renderer/features/workspace/lib/output';
import { NO_FACTS } from '../../../src/renderer/features/workspace/lib/stages';

const SD = { width: 854, height: 480, fps: 23.976, frames: 1422 };
const OUTPUT: OutputSettings = {
  directory: null,
  container: 'mkv',
  videoCodec: 'auto',
  quality: 18,
  hardwareEncoder: true,
};

describe('what a step changes, on its card', () => {
  it('says the size people talk about when the picture grows', () => {
    expect(changeOf(SD, { ...SD, width: 1708, height: 960 })).toBe('480p → 960p');
  });

  it('says the rate in whole frames when motion is smoothed', () => {
    expect(changeOf(SD, { ...SD, fps: 59.94 })).toBe('24 → 60 fps');
  });

  it('says nothing when nothing it can tell changed', () => {
    expect(changeOf(SD, SD)).toBeNull();
    expect(changeOf(NO_FACTS, { ...SD, fps: 60 })).toBeNull();
  });
});

describe('the output, in figures', () => {
  it('names the codec the file really gets', () => {
    expect(shownCodec(OUTPUT)).toBe('hevc');
    expect(shownCodec({ ...OUTPUT, videoCodec: 'h264' })).toBe('h264');
    expect(shownCodec({ ...OUTPUT, container: 'webm' })).toBe('av1');
  });

  it('reads size, rate, format and codec, leaving out what is not known', () => {
    expect(outputFacts({ ...SD, width: 1708, height: 960, fps: 60 }, OUTPUT)).toBe(
      '1708×960 · 60 fps · MKV · H.265',
    );
    expect(outputFacts(NO_FACTS, OUTPUT)).toBe('MKV · H.265');
  });

  it('shows where it is saved as a short breadcrumb', () => {
    expect(folderTrail(String.raw`C:\Users\ana\Documents\enhancr\outputs`)).toBe(
      'Documents › enhancr › outputs',
    );
  });
});

describe('the estimates', () => {
  it('judge the time from how fast this machine went before, and only then', () => {
    expect(minutesEstimate({ ...SD, frames: 6000 }, 20)).toBe(5);
    expect(minutesEstimate(SD, null)).toBeNull();
  });

  it('judge the size from the picture, its length and the quality asked for', () => {
    const size = sizeEstimate(SD, OUTPUT) ?? 0;

    expect(size).toBeGreaterThan(0);
    expect(sizeEstimate(SD, { ...OUTPUT, quality: 24 })).toBeCloseTo(size / 2);
    expect(sizeEstimate(NO_FACTS, OUTPUT)).toBeNull();
  });
});
