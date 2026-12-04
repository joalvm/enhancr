import { useStore } from 'zustand';
import { basename } from '../../media/format';
import { selectSource } from './workspace-selectors';
import { workspaceStore } from './workspace-store';

/**
 * The video on the stage, as a window title names its document: the file name
 * alone. What the video is lives once, in the chain; with no video the title
 * bar names nothing.
 */
export function SourceFacts() {
  const source = useStore(workspaceStore, selectSource);

  return (
    <div data-part="source-facts" className="flex min-w-0 items-center text-xs">
      {source === null ? null : (
        <span title={source} className="truncate text-secondary">
          {basename(source)}
        </span>
      )}
    </div>
  );
}
