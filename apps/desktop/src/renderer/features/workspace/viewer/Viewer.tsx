import { cn } from '@ui';
import { useStore } from 'zustand';
import { usePlayer } from '../hooks/use-player';
import { selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { Transport } from './Transport';
import { ViewerEmpty } from './ViewerEmpty';
import { ViewerVideo } from './ViewerVideo';

type ViewerProps = {
  /** A file is being dragged over the window. */
  dragging: boolean;
};

/** The stage: the video letterboxed on black, with its transport underneath. */
export function Viewer({ dragging }: ViewerProps) {
  const source = useStore(workspaceStore, selectSource);
  const { failed } = usePlayer();
  const playable = source !== null && !failed;

  return (
    <section
      data-part="viewer"
      className={cn(
        'relative flex min-h-0 min-w-0 flex-1 flex-col',
        playable ? 'bg-stage' : 'bg-canvas',
        dragging && 'ring-accent ring-1 ring-inset',
      )}
    >
      {playable ? (
        <>
          <ViewerVideo />
          <Transport />
        </>
      ) : (
        <ViewerEmpty dragging={dragging} />
      )}
    </section>
  );
}
