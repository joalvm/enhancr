import { useMessages } from '@i18n';
import { Seek } from '@ui';
import { useStore } from 'zustand';
import { usePlayer } from '../hooks/use-player';
import { rangeShare } from '../lib/preview';
import { selectFrameCount, selectPreview } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** The playhead's track, with the stretch the preview covers marked on it. */
export function TransportSeek() {
  const { t } = useMessages('workspace');
  const { time, duration, seek } = usePlayer();
  const preview = useStore(workspaceStore, selectPreview);
  const total = useStore(workspaceStore, selectFrameCount);
  const marked =
    preview === null || total === null || total <= 0 ? null : rangeShare(preview.range, total);

  return (
    <Seek
      progress={duration > 0 ? time / duration : 0}
      marked={marked}
      label={t('viewer.seek')}
      onSeek={seek}
    />
  );
}
