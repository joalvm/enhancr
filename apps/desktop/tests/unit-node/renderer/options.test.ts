import { describe, expect, it } from 'vitest';
import { MULTIPLIERS } from '../../../src/renderer/features/workspace/lib/frame-rate';
import {
  containerOptions,
  memberOf,
  smoothnessOptions,
} from '../../../src/renderer/features/workspace/lib/options';

describe('the smoothness choices', () => {
  it('are the frame rates each one gives, for the video on the stage', () => {
    expect(smoothnessOptions(24).map((option) => option.label)).toEqual([
      '48 fps',
      '72 fps',
      '96 fps',
    ]);
  });

  it('count whole frames, as a person says a rate', () => {
    expect(smoothnessOptions(23.976).map((option) => option.label)).toEqual([
      '48 fps',
      '72 fps',
      '96 fps',
    ]);
  });

  it('say the factor alone when the video does not say its frame rate', () => {
    expect(smoothnessOptions(null).map((option) => option.label)).toEqual(['×2', '×3', '×4']);
  });

  it('block the ones that would pass 60 frames a second, and say so', () => {
    const options = smoothnessOptions(24);

    expect(options.map((option) => option.disabled)).toEqual([false, true, true]);
    expect(options[1]?.hint).toBe('Past 60 fps');
  });

  it('keep the setting a step already has choosable, even when the video no longer allows it', () => {
    expect(smoothnessOptions(60, 2).map((option) => option.disabled)).toEqual([false, true, true]);
  });

  it('block nothing before the video has been read', () => {
    expect(smoothnessOptions(null).every((option) => !option.disabled)).toBe(true);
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
