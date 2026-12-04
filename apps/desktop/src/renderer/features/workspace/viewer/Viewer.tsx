import { cn } from '@ui';
import { useStore } from 'zustand';
import { usePlayer } from '../hooks/use-player';
import { selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { FirstUse } from './FirstUse';
import { Transport } from './Transport';
import { ViewerStage } from './ViewerStage';
import { ViewerToolbar } from './ViewerToolbar';
import { ViewerUnplayable } from './ViewerUnplayable';

type ViewerProps = {
  /** A file is being dragged over the window. */
  dragging: boolean;
};

/** The stage: what is shown above, the picture on black, the transport underneath. */
export function Viewer({ dragging }: ViewerProps) {
  const source = useStore(workspaceStore, selectSource);
  const { failed } = usePlayer();

  if (source === null) {
    return <FirstUse dragging={dragging} />;
  }

  if (failed) {
    return <ViewerUnplayable />;
  }

  return (
    <section
      data-part="viewer"
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col bg-stage',
        dragging && 'ring-1 ring-accent ring-inset',
      )}
    >
      <ViewerToolbar />
      <ViewerStage />
      <Transport />
    </section>
  );
}
