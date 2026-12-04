import type { PropsWithChildren } from 'react';
import { useStore } from 'zustand';
import { PlayerContext } from './hooks/player-context';
import { useHandoff } from './hooks/use-handoff';
import { useOpenVideo } from './hooks/use-open-video';
import { usePlayerKeys } from './hooks/use-player-keys';
import { useShortcut } from './hooks/use-shortcut';
import { useVideoDrop } from './hooks/use-video-drop';
import { useVideoPlayer } from './hooks/use-video-player';
import { Inspector } from './inspector/Inspector';
import { isChord } from './lib/keys';
import { Viewer } from './viewer/Viewer';
import { selectFps, selectSource } from './workspace-selectors';
import { workspaceStore } from './workspace-store';

function isOpenChord(event: KeyboardEvent): boolean {
  return isChord(event, 'o');
}

function openPath(path: string): void {
  void workspaceStore.getState().open(path);
}

/**
 * Where all the work happens: the video on the left with what sits under it,
 * what will be done to it on the right. The video takes the room; the chain
 * keeps its width up to its cap.
 */
export function Workspace({ children }: PropsWithChildren) {
  const fps = useStore(workspaceStore, selectFps);
  const source = useStore(workspaceStore, selectSource);
  const openVideo = useOpenVideo();
  const dragging = useVideoDrop(openPath);
  const player = useVideoPlayer(fps, source);

  usePlayerKeys(player);
  useHandoff();
  useShortcut(isOpenChord, () => void openVideo());

  return (
    <main data-part="workspace" className="flex min-h-0 min-w-0 flex-1">
      <div
        data-part="stage-column"
        className="flex min-h-0 min-w-0 shrink grow-999 basis-160 flex-col"
      >
        <PlayerContext value={player}>
          <Viewer dragging={dragging} />
        </PlayerContext>
        {children}
      </div>
      <div
        data-part="inspector-column"
        className="flex min-h-0 max-w-inspector-max min-w-0 shrink grow basis-inspector"
      >
        <Inspector />
      </div>
    </main>
  );
}
