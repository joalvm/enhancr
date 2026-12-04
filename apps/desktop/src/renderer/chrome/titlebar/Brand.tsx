import { useMessages } from '@i18n';

/** The app's mark and name, as a desktop app says it: the word alone, after its sign. */
export function Brand() {
  const { t } = useMessages('shell');

  return (
    <span data-part="brand" className="flex shrink-0 items-center gap-2">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="1" y="1" width="22" height="22" rx="6" className="fill-accent-solid" />
        <path
          d="M12 5.5l1.7 4.8 4.8 1.7-4.8 1.7L12 18.5l-1.7-4.8L5.5 12l4.8-1.7z"
          className="fill-accent-foreground"
        />
      </svg>
      <span className="text-sm font-heading tracking-tight text-primary">{t('app.name')}</span>
    </span>
  );
}
