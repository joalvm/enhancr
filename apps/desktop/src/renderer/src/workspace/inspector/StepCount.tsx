import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { selectStepCount } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** How many enhancements the chain holds, as a quiet count by its title — none worth counting says nothing. */
export function StepCount() {
  const count = useStore(workspaceStore, selectStepCount);

  if (count === 0) {
    return null;
  }

  return <span className="text-xs text-muted tabular-nums">{msg.chain.count(count)}</span>;
}
