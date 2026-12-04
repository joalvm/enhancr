import './i18next.d';

export type { i18n as I18nInstance } from 'i18next';
export { createI18n } from './create-i18n';
export {
  formatClock,
  formatDuration,
  formatFrameRate,
  formatGigabytes,
  formatInteger,
  formatPercent,
  formatSpeed,
  formatTimeOfDay,
} from './format';
export { useMessages } from './hooks/useMessages';
export { MessagesProvider } from './MessagesProvider';
export { resolveLanguage } from './resolve-language';
export { type Locale, NAMESPACES, type Namespace, resources } from './resources';
