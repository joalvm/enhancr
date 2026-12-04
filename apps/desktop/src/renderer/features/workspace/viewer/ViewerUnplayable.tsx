import { useMessages } from '@i18n';
import { Button, IconTile } from '@ui';
import { FileWarning } from 'lucide-react';
import { useStore } from 'zustand';
import { useOpenVideo } from '../hooks/use-open-video';
import { selectProbeFailed } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** A video this window cannot show: why, and that it can still be processed. */
export function ViewerUnplayable() {
  const { t } = useMessages('workspace');
  const probeFailed = useStore(workspaceStore, selectProbeFailed);
  const openVideo = useOpenVideo();

  return (
    <section
      data-part="viewer"
      className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3 bg-backdrop px-8 text-center"
    >
      <IconTile size="lg">
        <FileWarning size={24} strokeWidth={1.5} />
      </IconTile>
      <h1 className="text-xl font-heading text-primary">
        {probeFailed ? t('viewer.probeFailed') : t('viewer.previewUnavailable')}
      </h1>
      <p className="max-w-sm text-sm leading-relaxed text-secondary">{t('viewer.previewHint')}</p>
      <Button variant="secondary" size="lg" onClick={() => void openVideo()}>
        {t('viewer.browse')}
      </Button>
    </section>
  );
}
