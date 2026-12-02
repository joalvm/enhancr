import type { JobStep } from '@contracts';
import { memo, useMemo, useState } from 'react';
import { workspaceStore } from '../workspace-store';
import { StepBody } from './StepBody';
import { StepHeader } from './StepHeader';
import { StepContext, type StepContextValue } from './step-context';

type StepEntryProps = {
  id: string;
  /** Where the step stands in the chain; 0 is the first. */
  index: number;
};

function contextOf(
  id: string,
  index: number,
  expanded: boolean,
  setExpanded: StepContextValue['setExpanded'],
): StepContextValue {
  return {
    id,
    index,
    expanded,
    setExpanded,
    update: (change: (step: JobStep) => JobStep) => workspaceStore.getState().patch(id, change),
  };
}

/** One step on the chain: its line on top, its settings underneath while they are open. */
export const StepEntry = memo(function StepEntry({ id, index }: StepEntryProps) {
  const [expanded, setExpanded] = useState(true);
  const context = useMemo(() => contextOf(id, index, expanded, setExpanded), [id, index, expanded]);

  return (
    <StepContext value={context}>
      <div data-part="step" className="chain-node">
        <StepHeader />
        <StepBody />
      </div>
    </StepContext>
  );
});
