import type { PropsWithChildren } from 'react';
import { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from './create-i18n';
import type { Locale } from './resources';

type MessagesProviderProps = PropsWithChildren<{
  locale: Locale;
}>;

/** Provides a reactive i18next tree synchronized with the active locale. */
export function MessagesProvider({ locale, children }: MessagesProviderProps) {
  const [instance] = useState(() => createI18n(locale));

  useEffect(() => {
    if (instance.language !== locale) {
      void instance.changeLanguage(locale);
    }
  }, [instance, locale]);

  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}
