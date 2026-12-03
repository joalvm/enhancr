import type { AppearanceSettings, ThemeId } from '@contracts';
import { type BrowserWindow, nativeTheme } from 'electron';

const DARK_CANVAS_BG = '#0d0e11';
const LIGHT_CANVAS_BG = '#f2f4f7';

/** Matches `--canvas` in packages/ui so window creation and theme switches never flash. */
export function themeBackgroundColor(theme: ThemeId): string {
  return theme.startsWith('dark') ? DARK_CANVAS_BG : LIGHT_CANVAS_BG;
}

/** Resolves the startup theme from persisted settings and OS appearance before painting. */
export function resolveStartupTheme(appearance: AppearanceSettings, systemDark: boolean): ThemeId {
  if (appearance.themeMode === 'system') {
    return systemDark ? appearance.nightTheme : appearance.dayTheme;
  }

  return appearance.theme;
}

/** Applies Electron's native theme polarity and window canvas color for a resolved theme. */
export function applyWindowAppearance(window: BrowserWindow | null, theme: ThemeId): void {
  nativeTheme.themeSource = theme.startsWith('dark') ? 'dark' : 'light';
  window?.setBackgroundColor(themeBackgroundColor(theme));
}
