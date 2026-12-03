import i18next, { type i18n as I18nInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { type Locale, NAMESPACES, resources } from './resources';

/**
 * Creates a self-contained, synchronous i18next instance bound to all local JSON
 * namespaces. Never uses a global singleton so tests and trees stay isolated.
 */
export function createI18n(locale: Locale = 'en'): I18nInstance {
  const instance = i18next.createInstance();

  void instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: 'en',
    supportedLngs: ['en', 'es'],
    ns: [...NAMESPACES],
    defaultNS: 'common',
    resources,
    interpolation: { escapeValue: false },
    initAsync: false,
    returnNull: false,
  });

  return instance;
}
