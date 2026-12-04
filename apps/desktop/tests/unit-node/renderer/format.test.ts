import { describe, expect, it } from 'vitest';
import { formatSize, formatTimestamp, qualityLabel } from '../../../src/renderer/media/format';

describe('the size of a picture as people name it', () => {
  it('is its height in lines', () => {
    expect(qualityLabel(480)).toBe('480p');
    expect(qualityLabel(486)).toBe('486p');
    expect(qualityLabel(1080)).toBe('1080p');
  });

  it('is 4K and 8K from where those names start', () => {
    expect(qualityLabel(2160)).toBe('4K');
    expect(qualityLabel(4320)).toBe('8K');
  });

  it('is not known without a height', () => {
    expect(qualityLabel(null)).toBe(null);
  });
});

describe('when a job was queued', () => {
  const today = new Date(2026, 11, 2, 18, 0).getTime();

  it('shows only the time for jobs queued today', () => {
    const earlier = new Date(2026, 11, 2, 9, 5).getTime();

    expect(formatTimestamp(earlier, today)).toBe('09:05');
  });

  it('includes day and month for jobs from an earlier day', () => {
    const yesterday = new Date(2026, 11, 1, 21, 30).getTime();

    expect(formatTimestamp(yesterday, today)).toBe('01/12 21:30');
  });

  it('falls back to a dash for invalid timestamps', () => {
    expect(formatTimestamp(0, today)).toBe('—');
    expect(formatTimestamp(Number.NaN, today)).toBe('—');
  });
});

describe('how big a file is', () => {
  it('reads with the decimal mark of the language shown', () => {
    const mb = 1024 * 1024;

    expect(formatSize(10.3 * mb, 'es')).toBe('10,3 MB');
    expect(formatSize(10.3 * mb, 'en')).toBe('10.3 MB');
    expect(formatSize(812 * mb, 'es')).toBe('812 MB');
    expect(formatSize(1.5 * 1024 * mb, 'es')).toBe('1,50 GB');
    expect(formatSize(null, 'es')).toBe('—');
  });
});
