import { useMessages } from '@i18n';
import { StatusDot } from '@ui';
import { useStore } from 'zustand';
import { formatSize, qualityLabel } from '../../../media/format';
import { connectionStore, selectConnected } from '../../../shell/connection-store';
import { selectProbe, selectProbeFailed } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/**
 * What else is worth knowing about the video, in the words of someone watching
 * it: how sharp it is, how big it is, whether it has sound — or why it could
 * not be read.
 */
export function SourceDetail() {
  const { t } = useMessages('workspace');
  const { t: tShell } = useMessages('shell');
  const probe = useStore(workspaceStore, selectProbe);
  const probeFailed = useStore(workspaceStore, selectProbeFailed);
  const connected = useStore(connectionStore, selectConnected);

  // Refused because the app is still starting is not the video's fault.
  if (probeFailed) {
    return connected ? (
      <p className="text-xs text-danger">{t('viewer.probeFailed')}</p>
    ) : (
      <p className="flex items-center gap-1.5 text-xs text-warning">
        <StatusDot tone="warning" waiting />
        {tShell('backend.connecting')}
      </p>
    );
  }

  if (probe === null) {
    return null;
  }

  const audio = probe.streams.filter((stream) => stream.type === 'audio').length;
  const subtitles = probe.streams.filter((stream) => stream.type === 'subtitle').length;
  const parts = [
    qualityLabel(probe.height),
    formatSize(probe.sizeBytes),
    audio === 0 ? t('facts.noAudio') : t('facts.audio', { count: audio }),
    subtitles === 0 ? null : t('facts.subtitles', { count: subtitles }),
  ].filter((part) => part !== null && part !== '—');

  if (parts.length === 0) {
    return null;
  }

  return <p className="truncate text-xs text-muted">{parts.join(' · ')}</p>;
}
