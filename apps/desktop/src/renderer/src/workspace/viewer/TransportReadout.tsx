import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { formatDuration } from '../../media/format';
import { usePlayer } from '../hooks/use-player';
import { selectFps } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const NONE = '—';

/** Where the playhead is and how long the road is, in time and in frames. */
export function TransportReadout() {
  const { time, duration } = usePlayer();
  const fps = useStore(workspaceStore, selectFps);

  // Frames are counted only from a frame rate the file itself declares.
  const rate = fps !== null && fps > 0 ? fps : null;
  const frame = rate === null ? NONE : Math.round(time * rate).toLocaleString();
  const total =
    rate === null || duration <= 0 ? NONE : Math.round(duration * rate).toLocaleString();

  return (
    <div
      data-part="transport-readout"
      className="flex shrink-0 items-center gap-1.5 text-xs text-secondary tabular-nums"
    >
      <span>{formatDuration(time)}</span>
      <span className="text-faint">/</span>
      <span>{formatDuration(duration)}</span>
      <span className="text-faint">·</span>
      <span className="text-muted">{msg.viewer.frameOf(frame, total)}</span>
    </div>
  );
}
