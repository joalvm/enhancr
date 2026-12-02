import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { msg } from '../../app/messages';
import { IconButton } from '../../components/ui/IconButton';
import { usePlayer } from '../hooks/use-player';

/** Frame back, play or pause, frame forward. */
export function TransportButtons() {
  const { playing, toggle, step } = usePlayer();

  return (
    <div data-part="transport-buttons" className="flex shrink-0 items-center gap-0.5">
      <IconButton label={msg.viewer.stepBack} onClick={() => step(-1)}>
        <SkipBack size={14} strokeWidth={1.5} />
      </IconButton>
      <IconButton label={playing ? msg.viewer.pause : msg.viewer.play} onClick={toggle}>
        {playing ? (
          <Pause size={16} strokeWidth={1.5} className="fill-current" />
        ) : (
          <Play size={16} strokeWidth={1.5} className="fill-current" />
        )}
      </IconButton>
      <IconButton label={msg.viewer.stepForward} onClick={() => step(1)}>
        <SkipForward size={14} strokeWidth={1.5} />
      </IconButton>
    </div>
  );
}
