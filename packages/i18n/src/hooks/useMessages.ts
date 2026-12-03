import { useTranslation } from 'react-i18next';
import type { Locale, Namespace } from '../resources';

/** Typed hook returning `t` scoped to a namespace plus the active `Locale`. */
export function useMessages<N extends Namespace>(namespace: N) {
  const { t, i18n } = useTranslation(namespace);
  const locale: Locale = i18n.language === 'es' ? 'es' : 'en';
  return { t, locale, i18n };
}
