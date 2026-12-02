import { FileVideo } from 'lucide-react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Button } from '../../components/ui/Button';
import { basename } from '../../media/format';
import { useOpenVideo } from '../hooks/use-open-video';
import { formatFacts, knownFacts, NO_FACTS } from '../lib/stages';
import { selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainBadge } from './ChainBadge';
import { useChain } from './hooks/use-chain';
import { SourceDetail } from './SourceDetail';

/** Where the video enters the chain: its file and what it really is. */
export function SourceNode() {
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
        <h2 className="text-sm font-emphasis text-primary">{msg.chain.source}</h2>
        {source === null ? null : (
          <div className="ml-auto">
            <Button variant="ghost" onClick={() => void openVideo()}>
              {msg.viewer.change}
            </Button>
          </div>
        )}
      </div>
      {source === null ? (
        <div className="mt-0.5">
          <Button onClick={() => void openVideo()}>{msg.viewer.browse}</Button>
        </div>
      ) : (
        <p title={source} className="truncate text-sm text-secondary">
          {basename(source)}
        </p>
      )}
      {/* Nothing is listed until there is something to say: a row of dashes says nothing. */}
      {known ? (
        <p className="text-xs text-muted tabular-nums">
          {formatFacts(facts[0] ?? NO_FACTS, msg.facts.unknown)}
        </p>
      ) : null}
      <SourceDetail />
    </div>
  );
}
