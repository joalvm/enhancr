import { useMessages } from '@i18n';
import { Seek } from '@ui';
import { usePlayer } from '../hooks/use-player';

/** The playhead's track: as wide as the transport allows. */
export function TransportSeek() {
  const { t } = useMessages('workspace');
  const { time, duration, seek } = usePlayer();

  return (
    <Seek progress={duration > 0 ? time / duration : 0} label={t('viewer.seek')} onSeek={seek} />
  );
}
