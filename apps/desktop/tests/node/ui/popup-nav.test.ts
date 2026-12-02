import { describe, expect, it } from 'vitest';
import { matched, walked } from '../../../src/renderer/src/components/ui/lib/popup-nav';

describe('walking a list with the keyboard', () => {
  it('moves one entry at a time and stops at both ends', () => {
    expect(walked('ArrowDown', 0, 3)).toBe(1);
    expect(walked('ArrowDown', 2, 3)).toBe(2);
    expect(walked('ArrowUp', 2, 3)).toBe(1);
    expect(walked('ArrowUp', 0, 3)).toBe(0);
  });

  it('jumps to the first and the last entry', () => {
    expect(walked('Home', 2, 3)).toBe(0);
    expect(walked('End', 0, 3)).toBe(2);
  });

  it('leaves every other key alone', () => {
    expect(walked('Enter', 1, 3)).toBe(null);
    expect(walked('a', 1, 3)).toBe(null);
  });

  it('has nowhere to go in an empty list', () => {
    expect(walked('ArrowDown', -1, 0)).toBe(null);
  });
});

describe('finding an entry by typing its first letters', () => {
  const labels = ['MKV', 'MP4', 'WebM'];

  it('lands on the next entry that starts with what was typed, going round once', () => {
    expect(matched(labels, 'm', 2)).toBe(0);
    expect(matched(labels, 'm', 0)).toBe(1);
    expect(matched(labels, 'w', 1)).toBe(2);
  });

  it('tells apart two entries that share a first letter', () => {
    expect(matched(labels, 'mp', 0)).toBe(1);
  });

  it('starts from the top when nothing is current', () => {
    expect(matched(labels, 'web', -1)).toBe(2);
  });

  it('stays put when nothing starts with it', () => {
    expect(matched(labels, 'z', 0)).toBe(null);
    expect(matched(labels, '', 0)).toBe(null);
  });
});
