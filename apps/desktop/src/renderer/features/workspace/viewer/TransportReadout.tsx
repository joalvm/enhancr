import { formatInteger, useMessages } from '@i18n';
import { useStore } from 'zustand';
import { formatDuration } from '../../../media/format';
import { usePlayer } from '../hooks/use-player';
import { selectFps } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const NONE = '—';

/** Where the playhead is and how long the road is, in time and in frames. */
export function TransportReadout() {
  const { t, locale } = useMessages('workspace');
  const { time, duration } = usePlayer();
  const fps = useStore(workspaceStore, selectFps);

  // Frames are counted only from a frame rate the file itself declares.
  const rate = fps !== null && fps > 0 ? fps : null;
  const frame = rate === null ? NONE : formatInteger(Math.round(time * rate), locale);
  const total =
    rate === null || duration <= 0 ? NONE : formatInteger(Math.round(duration * rate), locale);

  return (
    <div
      data-part="transport-readout"
      className="flex shrink-0 items-center gap-1.5 font-mono text-xs text-secondary tabular-nums"
    >
      <span>{formatDuration(time)}</span>
      <span className="text-faint">/</span>
      <span>{formatDuration(duration)}</span>
      <span className="text-faint">·</span>
      <span className="text-muted">{t('viewer.frameOf', { frame, total })}</span>
    </div>
  );
}
