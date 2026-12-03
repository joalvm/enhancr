import { useMessages } from '@i18n';

/** The app's name, as a desktop app says it: the word alone. */
export function Brand() {
  const { t } = useMessages('shell');

  return (
    <span className="shrink-0 text-sm font-heading tracking-tight text-primary">
      {t('app.name')}
    </span>
  );
}
