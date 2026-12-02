import { msg } from '../../app/messages';
import { Seek } from '../../components/ui/Seek';
import { usePlayer } from '../hooks/use-player';

/** The playhead's track: as wide as the transport allows. */
export function TransportSeek() {
  const { time, duration, seek } = usePlayer();

  return (
    <Seek progress={duration > 0 ? time / duration : 0} label={msg.viewer.seek} onSeek={seek} />
  );
}
