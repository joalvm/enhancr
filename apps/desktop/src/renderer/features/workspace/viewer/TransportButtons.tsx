import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { Pause, Play, StepBack, StepForward } from 'lucide-react';
import { usePlayer } from '../hooks/use-player';

/** Frame back, play or pause, frame forward. */
export function TransportButtons() {
  const { t } = useMessages('workspace');
  const { playing, toggle, step } = usePlayer();

  return (
    <div data-part="transport-buttons" className="flex shrink-0 items-center gap-1">
      <IconButton look="transport" label={t('viewer.stepBack')} onClick={() => step(-1)}>
        <StepBack aria-hidden="true" size={15} strokeWidth={1.75} />
      </IconButton>
      <IconButton
        look="play"
        label={playing ? t('viewer.pause') : t('viewer.play')}
        onClick={toggle}
      >
        {playing ? (
          <Pause aria-hidden="true" size={15} strokeWidth={2} className="fill-current" />
        ) : (
          <Play aria-hidden="true" size={15} strokeWidth={2} className="ml-0.5 fill-current" />
        )}
      </IconButton>
      <IconButton look="transport" label={t('viewer.stepForward')} onClick={() => step(1)}>
        <StepForward aria-hidden="true" size={15} strokeWidth={1.75} />
      </IconButton>
    </div>
  );
}
