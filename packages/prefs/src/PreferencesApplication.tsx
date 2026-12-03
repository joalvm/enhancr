import type { AppearanceSettings, ThemeId } from '@contracts';
import { MessagesProvider, resolveLanguage } from '@i18n';
import type { PropsWithChildren } from 'react';
import { useLayoutEffect } from 'react';
import { useAppliedTheme } from './theme/useAppliedTheme';

type PreferencesApplicationProps = PropsWithChildren<{
  appearance: AppearanceSettings;
  /** Optional host bridge hook (e.g., Electron nativeTheme + BrowserWindow canvas sync). */
  onAppliedTheme?: (theme: ThemeId) => void;
}>;

/**
 * Applies theme, density, document language and i18next provider synchronously before
 * paint (`useLayoutEffect`) so the first painted frame never flashes wrong styles or locale.
 */
export function PreferencesApplication({
  appearance,
  onAppliedTheme,
  children,
}: PreferencesApplicationProps) {
  const appliedTheme = useAppliedTheme(appearance);
  const resolvedLang = resolveLanguage(
    appearance.language,
    typeof navigator === 'undefined' ? undefined : navigator.language,
  );

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = appliedTheme;
    root.dataset.density = appearance.density;
    root.lang = resolvedLang;
    onAppliedTheme?.(appliedTheme);
  }, [appliedTheme, appearance.density, resolvedLang, onAppliedTheme]);

  return <MessagesProvider locale={resolvedLang}>{children}</MessagesProvider>;
}
