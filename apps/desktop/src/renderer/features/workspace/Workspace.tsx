import type { PropsWithChildren } from 'react';
import { useStore } from 'zustand';
import { PlayerContext } from './hooks/player-context';
import { usePlayerKeys } from './hooks/use-player-keys';
import { useVideoDrop } from './hooks/use-video-drop';
import { useVideoPlayer } from './hooks/use-video-player';
import { Inspector } from './inspector/Inspector';
import { Viewer } from './viewer/Viewer';
import { selectFps, selectOpenVideo } from './workspace-selectors';
import { workspaceStore } from './workspace-store';

/** Where all the work happens: the video on the left, what will be done to it on the right. */
export function Workspace({ children }: PropsWithChildren) {
  const fps = useStore(workspaceStore, selectFps);
  const open = useStore(workspaceStore, selectOpenVideo);
  const dragging = useVideoDrop(open);
  const player = useVideoPlayer(fps);

  usePlayerKeys(player);

  return (
    <main data-part="workspace" className="flex min-h-0 min-w-0 flex-1">
      <div data-part="stage-column" className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PlayerContext value={player}>
          <Viewer dragging={dragging} />
        </PlayerContext>
        {children}
      </div>
      <div data-part="inspector-column" className="w-inspector shrink-0 hairline-l">
        <Inspector />
      </div>
    </main>
  );
}
