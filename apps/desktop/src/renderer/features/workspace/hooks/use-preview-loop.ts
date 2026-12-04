import { useEffect } from 'react';
import { useStore } from 'zustand';
import { selectFps, selectPreview, selectView } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import type { Player } from './player-context';

/** While the preview is on screen, the playhead stays inside the stretch it covers, round and round. */
export function usePreviewLoop(player: Player): void {
  const view = useStore(workspaceStore, selectView);
  const preview = useStore(workspaceStore, selectPreview);
  const fps = useStore(workspaceStore, selectFps);
  const { time, seekTo } = player;

  useEffect(() => {
    if (view === 'original' || preview?.status !== 'ready' || fps === null) {
      return;
    }

    const start = preview.range.start / fps;
    const end = preview.range.end / fps;

    if (time < start - 0.01 || time >= end) {
      seekTo(start);
    }
  }, [view, preview, fps, time, seekTo]);
}
