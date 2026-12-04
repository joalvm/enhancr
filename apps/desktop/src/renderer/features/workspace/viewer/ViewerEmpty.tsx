import { useMessages } from '@i18n';
import { Button, cn } from '@ui';
import { Film } from 'lucide-react';
import { useStore } from 'zustand';
import { useOpenVideo } from '../hooks/use-open-video';
import { selectProbeFailed, selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

type ViewerEmptyProps = {
  dragging: boolean;
};

/** What the stage says with no picture on it: how to get one here, or why this one could not be shown. */
export function ViewerEmpty({ dragging }: ViewerEmptyProps) {
  const { t } = useMessages('workspace');
  const source = useStore(workspaceStore, selectSource);
  const probeFailed = useStore(workspaceStore, selectProbeFailed);
  const openVideo = useOpenVideo();

  // A video is on the stage that this window cannot show: it can still be queued.
  const loaded = source !== null;
  let title = t('viewer.drop');
  if (loaded) {
    title = probeFailed ? t('viewer.probeFailed') : t('viewer.previewUnavailable');
  }
  const hint = loaded ? t('viewer.previewHint') : t('viewer.dropHint');

  return (
    <div
      data-part="viewer-empty"
      className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center"
    >
      <div
        aria-hidden="true"
        className={cn(
          'mb-4 flex size-12 items-center justify-center rounded-lg border border-dashed',
          dragging ? 'border-accent text-accent' : 'border-hairline-strong text-faint',
        )}
      >
        <Film size={20} strokeWidth={1.25} />
      </div>
      <p className={cn('text-xl font-heading', dragging ? 'text-accent' : 'text-primary')}>
        {title}
      </p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-secondary">{hint}</p>
      <div className="mt-5">
        <Button variant="primary" onClick={() => void openVideo()}>
          {t('viewer.browse')}
        </Button>
      </div>
    </div>
  );
}
