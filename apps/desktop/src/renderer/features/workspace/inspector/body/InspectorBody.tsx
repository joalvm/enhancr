import { useStore } from 'zustand';
import { selectSource, selectStepCount } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { AddStep } from './AddStep';
import { PresetPicker } from './PresetPicker';
import { SourceCard } from './SourceCard';
import { StepCards } from './StepCards';

/** The part that scrolls: the video going in, then the enhancements — or, with none yet, the presets to start from. */
export function InspectorBody() {
  const source = useStore(workspaceStore, selectSource);
  const count = useStore(workspaceStore, selectStepCount);

  return (
    <div
      data-part="inspector-body"
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
    >
      {source === null ? null : <SourceCard />}
      {count === 0 ? <PresetPicker /> : <StepCards />}
      <AddStep />
    </div>
  );
}
