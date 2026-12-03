import { useMessages } from '@i18n';

/** What the drawer says with nothing to list. */
export function QueueEmpty() {
  const { t } = useMessages('queue');

  return (
    <div
      data-part="queue-empty"
      className="flex flex-1 flex-col items-center justify-center gap-0.5"
    >
      <p className="text-sm text-secondary">{t('empty')}</p>
      <p className="text-xs text-muted">{t('emptyHint')}</p>
    </div>
  );
}
