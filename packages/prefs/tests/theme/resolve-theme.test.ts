import { defaultAppSettings } from '@contracts';
import { describe, expect, it } from 'vitest';
import { isDarkTheme, resolveTheme } from '../../src/theme/resolve-theme';

describe('resolveTheme', () => {
  const base = defaultAppSettings.appearance;

  it('returns the manual theme regardless of OS preference when themeMode is manual', () => {
    expect(resolveTheme({ ...base, themeMode: 'manual', theme: 'light' }, true)).toBe('light');
    expect(resolveTheme({ ...base, themeMode: 'manual', theme: 'dark-contrast' }, false)).toBe(
      'dark-contrast',
    );
  });

  it('chooses dayTheme or nightTheme according to OS preference when themeMode is system', () => {
    const prefs = {
      ...base,
      themeMode: 'system' as const,
      dayTheme: 'light-contrast' as const,
      nightTheme: 'dark-contrast' as const,
    };
    expect(resolveTheme(prefs, false)).toBe('light-contrast');
    expect(resolveTheme(prefs, true)).toBe('dark-contrast');
  });

  it('classifies dark vs light polarity accurately', () => {
    expect(isDarkTheme('dark')).toBe(true);
    expect(isDarkTheme('dark-contrast')).toBe(true);
    expect(isDarkTheme('light')).toBe(false);
    expect(isDarkTheme('light-contrast')).toBe(false);
  });
});
