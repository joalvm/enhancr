import { useStore } from 'zustand';
import { selectSource } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { OptionsList } from '../options/OptionsList';
import { SourceCard } from './SourceCard';

/** The part that scrolls: the video going in, then the eight options, on in the chain or waiting. */
export function InspectorBody() {
  const source = useStore(workspaceStore, selectSource);

  return (
    <div
      data-part="inspector-body"
      className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3"
    >
      {source === null ? null : <SourceCard />}
      <OptionsList />
    </div>
  );
}
