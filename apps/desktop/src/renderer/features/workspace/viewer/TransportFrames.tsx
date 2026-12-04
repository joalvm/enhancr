import { formatInteger, useMessages } from '@i18n';
import { useStore } from 'zustand';
import { usePlayer } from '../hooks/use-player';
import { selectFps, selectFrameCount } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const NONE = '—';

/** The frame under the playhead and how many there are: `412 / 1422`. */
export function TransportFrames() {
  const { locale } = useMessages('workspace');
  const { time } = usePlayer();
  const fps = useStore(workspaceStore, selectFps);
  const total = useStore(workspaceStore, selectFrameCount);

  // Frames are counted only from a frame rate the file itself declares.
  const frame = fps === null || fps <= 0 ? NONE : formatInteger(Math.round(time * fps), locale);

  return (
    <span
      data-part="transport-frames"
      className="shrink-0 font-mono text-xs whitespace-nowrap text-muted tabular-nums"
    >
      {frame} / {total === null ? NONE : formatInteger(total, locale)}
    </span>
  );
}
