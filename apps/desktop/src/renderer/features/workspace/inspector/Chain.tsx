import { useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import { AddStep } from './AddStep';
import { ChainContext, type ChainContextValue } from './chain-context';
import { useStages } from './hooks/use-stages';
import { SourceNode } from './SourceNode';
import { StepList } from './StepList';

function contextOf(
  facts: ChainContextValue['facts'],
  catalog: ChainContextValue['catalog'],
): ChainContextValue {
  return { facts, catalog };
}

/** The chain as a line from the video to the last enhancement: what the video is and what is done to it, in order. */
export function Chain() {
  const facts = useStages();
  const catalog = useStore(modelsStore, selectCatalog);

  return (
    <ChainContext value={useMemo(() => contextOf(facts, catalog), [facts, catalog])}>
      <div data-part="chain" className="chain">
        <SourceNode />
        <StepList />
        <AddStep />
      </div>
    </ChainContext>
  );
}
