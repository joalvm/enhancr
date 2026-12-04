import { useStore } from 'zustand';
import { selectSource, selectSubmitBlock } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { OutputDetails } from './OutputDetails';
import { OutputFolder } from './OutputFolder';
import { OutputSummary } from './OutputSummary';
import { SubmitButtons } from './SubmitButtons';
import { SubmitHint } from './SubmitHint';

/** What comes out and where it goes, then the way to start — always on screen under the chain. */
export function InspectorFooter() {
  const source = useStore(workspaceStore, selectSource);
  const block = useStore(workspaceStore, selectSubmitBlock);

  return (
    <footer
      data-part="inspector-footer"
      className="flex shrink-0 flex-col gap-2.5 p-3.5 hairline-t"
    >
      {source === null ? null : (
        <>
          <OutputSummary />
          <OutputFolder />
          <OutputDetails />
        </>
      )}
      {block === null ? null : <SubmitHint block={block} />}
      <SubmitButtons />
    </footer>
  );
}
