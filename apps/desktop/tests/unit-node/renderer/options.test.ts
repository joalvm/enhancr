import { describe, expect, it } from 'vitest';
import {
  containerOptions,
  MULTIPLIERS,
  memberOf,
  smoothnessOptions,
} from '../../../src/renderer/features/workspace/lib/options';

describe('the smoothness choices', () => {
  it('say how many frames per second each one gives for the video on the stage', () => {
    expect(smoothnessOptions(24).map((option) => option.label)).toEqual([
      '×2 · 48',
      '×3 · 72',
      '×4 · 96',
    ]);
  });

  it('count whole frames, as a person says a rate', () => {
    expect(smoothnessOptions(23.976).map((option) => option.label)).toEqual([
      '×2 · 48',
      '×3 · 72',
      '×4 · 96',
    ]);
  });

  it('count the frames only when the video says its frame rate', () => {
    expect(smoothnessOptions(null).map((option) => option.label)).toEqual(['×2', '×3', '×4']);
  });

  it('keep the settings themselves as their values', () => {
    expect(smoothnessOptions(24).map((option) => option.value)).toEqual(['2', '3', '4']);
  });
});

describe('the format choices', () => {
  it('each say what they are for, so a person can choose without knowing the names', () => {
    expect(containerOptions()).toEqual([
      { value: 'mkv', label: 'MKV', hint: 'Best quality. Keeps everything. Recommended.' },
      { value: 'mp4', label: 'MP4', hint: 'Plays on most phones and TVs.' },
      { value: 'webm', label: 'WebM', hint: 'For web pages.' },
    ]);
  });
});

describe('reading a setting back from its menu', () => {
  it('finds the value the menu handed over as text, and nothing in a text no value wrote', () => {
    expect(memberOf(MULTIPLIERS, '4')).toBe(4);
    expect(memberOf(MULTIPLIERS, '9')).toBe(undefined);
  });
});
