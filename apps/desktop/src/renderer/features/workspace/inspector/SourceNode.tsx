import { useMessages } from '@i18n';
import { Button } from '@ui';
import { FileVideo } from 'lucide-react';
import { useStore } from 'zustand';
import { basename } from '../../../media/format';
import { useOpenVideo } from '../hooks/use-open-video';
import { formatFacts, knownFacts, NO_FACTS } from '../lib/stages';
import { selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainBadge } from './ChainBadge';
import { useChain } from './hooks/use-chain';
import { SourceDetail } from './SourceDetail';

/** Where the video enters the chain: its file and what it really is. */
export function SourceNode() {
  const { t, locale, i18n } = useMessages('workspace');
  const source = useStore(workspaceStore, selectSource);
  const openVideo = useOpenVideo();
  const { facts } = useChain();
  const known = knownFacts(facts[0] ?? NO_FACTS);

  return (
    <div data-part="source-node" className="chain-node">
      <div className="flex h-control-sm items-center gap-2">
        <ChainBadge>
          <FileVideo aria-hidden="true" size={11} strokeWidth={1.5} />
        </ChainBadge>
        <h2 className="text-sm font-emphasis text-primary">{t('chain.source')}</h2>
        {source === null ? null : (
          <div className="ml-auto">
            <Button variant="ghost" onClick={() => void openVideo()}>
              {t('viewer.change')}
            </Button>
          </div>
        )}
      </div>
      {/* With no video the stage already offers the way in; the chain only says it is waiting. */}
      {source === null ? (
        <p className="text-sm text-muted">{t('chain.noVideo')}</p>
      ) : (
        <p title={source} className="truncate text-sm text-secondary">
          {basename(source)}
        </p>
      )}
      {/* Nothing is listed until there is something to say: a row of dashes says nothing. */}
      {known ? (
        <p className="font-mono text-xs text-muted tabular-nums">
          {formatFacts(facts[0] ?? NO_FACTS, t('facts.unknown'), i18n, locale)}
        </p>
      ) : null}
      <SourceDetail />
    </div>
  );
}
