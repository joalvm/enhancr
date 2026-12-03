import { useMessages } from '@i18n';

/** What the chain says while nothing is done to the video. */
export function ChainEmpty() {
  const { t } = useMessages('workspace');

  return (
    <p data-part="chain-empty" className="chain-node text-xs leading-relaxed text-muted">
      {t('chain.empty')}
    </p>
  );
}
