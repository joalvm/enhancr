import { createI18n, type Locale, resolveLanguage } from '@i18n';
import { Button } from '@ui';

type CrashScreenProps = {
  error: Error;
};

function fallbackLocale(): Locale {
  const docLang = typeof document === 'undefined' ? '' : document.documentElement.lang;
  if (docLang === 'es' || docLang === 'en') {
    return docLang;
  }
  return resolveLanguage(
    'system',
    typeof navigator === 'undefined' ? undefined : navigator.language,
  );
}

/** What the window shows when the interface itself failed: what happened, why, and the way back. */
export function CrashScreen({ error }: CrashScreenProps) {
  const i18n = createI18n(fallbackLocale());

  return (
    <div
      data-part="crash-screen"
      className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center"
    >
      <p className="text-md text-primary">{i18n.t('shell:error.title')}</p>
      <p className="max-w-md text-xs text-secondary select-text">{error.message}</p>
      <div className="mt-3">
        <Button variant="primary" onClick={() => window.location.reload()}>
          {i18n.t('shell:error.reload')}
        </Button>
      </div>
    </div>
  );
}
