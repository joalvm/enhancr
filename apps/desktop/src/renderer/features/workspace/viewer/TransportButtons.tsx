import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { usePlayer } from '../hooks/use-player';

/** Frame back, play or pause, frame forward. */
export function TransportButtons() {
  const { t } = useMessages('workspace');
  const { playing, toggle, step } = usePlayer();

  return (
    <div data-part="transport-buttons" className="flex shrink-0 items-center gap-0.5">
      <IconButton label={t('viewer.stepBack')} onClick={() => step(-1)}>
        <SkipBack size={14} strokeWidth={1.5} />
      </IconButton>
      <IconButton label={playing ? t('viewer.pause') : t('viewer.play')} onClick={toggle}>
        {playing ? (
          <Pause size={16} strokeWidth={1.5} className="fill-current" />
        ) : (
          <Play size={16} strokeWidth={1.5} className="fill-current" />
        )}
      </IconButton>
      <IconButton label={t('viewer.stepForward')} onClick={() => step(1)}>
        <SkipForward size={14} strokeWidth={1.5} />
      </IconButton>
    </div>
  );
}
