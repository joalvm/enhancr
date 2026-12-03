import type { AppearanceSettings, ThemeId } from '@contracts';

/** Resolves the concrete DOM theme from persisted appearance settings and OS dark state. */
export function resolveTheme(appearance: AppearanceSettings, systemDark: boolean): ThemeId {
  if (appearance.themeMode === 'system') {
    return systemDark ? appearance.nightTheme : appearance.dayTheme;
  }

  return appearance.theme;
}

/** True when the resolved theme uses the dark ramp. */
export function isDarkTheme(theme: ThemeId): boolean {
  return theme === 'dark' || theme === 'dark-contrast';
}
