import type { LanguagePreference } from '@contracts';
import type { Locale } from './resources';

/** Resolves a concrete supported locale from user preference and host/navigator locale string. */
export function resolveLanguage(
  preference: LanguagePreference,
  navigatorLanguage?: string,
): Locale {
  if (preference === 'en' || preference === 'es') {
    return preference;
  }

  const normalized = (navigatorLanguage ?? '').toLowerCase();
  return normalized.startsWith('es') ? 'es' : 'en';
}
