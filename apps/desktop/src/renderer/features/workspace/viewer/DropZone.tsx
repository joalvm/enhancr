import { useMessages } from '@i18n';
import { Button, cn, IconTile, Kbd } from '@ui';
import { Film } from 'lucide-react';
import { useOpenVideo } from '../hooks/use-open-video';

type DropZoneProps = {
  /** A file is being dragged over the window. */
  dragging: boolean;
};

/** Where a first video goes: dropped anywhere on the window, or chosen from disk. */
export function DropZone({ dragging }: DropZoneProps) {
  const { t } = useMessages('workspace');
  const openVideo = useOpenVideo();

  return (
    <div
      data-part="drop-zone"
      data-dragging={dragging}
      className={cn(
        'flex w-full max-w-150 flex-col items-center gap-3 rounded-xl border border-dashed px-8 py-12 text-center',
        'transition-colors duration-100',
        dragging ? 'border-accent bg-accent-soft' : 'border-hairline-selected',
      )}
    >
      <IconTile size="lg">
        <Film size={24} strokeWidth={1.5} />
      </IconTile>
      <h1 className="mt-1 text-xl font-heading text-primary">
        {dragging ? t('first.dropping') : t('first.title')}
      </h1>
      <p className="max-w-sm text-sm leading-relaxed text-secondary">{t('first.text')}</p>
      <div className="mt-2 flex items-center gap-2.5">
        <Button variant="primary" size="lg" onClick={() => void openVideo()}>
          {t('first.browse')}
        </Button>
        <Kbd>Ctrl O</Kbd>
      </div>
    </div>
  );
}
