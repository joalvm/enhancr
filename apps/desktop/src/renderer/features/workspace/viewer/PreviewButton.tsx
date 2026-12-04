import { useMessages } from '@i18n';
import { Button, Kbd } from '@ui';
import { Eye, X } from 'lucide-react';
import { useStore } from 'zustand';
import { usePlayer } from '../hooks/use-player';
import { useShortcut } from '../hooks/use-shortcut';
import { isLetter } from '../lib/keys';
import { selectFps, selectPreview, selectSubmitBlock } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const isP = (event: KeyboardEvent) => isLetter(event, 'p');

/** Renders a few seconds from the playhead through the chain — or calls off the one on its way. */
export function PreviewButton() {
  const { t } = useMessages('workspace');
  const { time } = usePlayer();
  const fps = useStore(workspaceStore, selectFps);
  const block = useStore(workspaceStore, selectSubmitBlock);
  const status = useStore(workspaceStore, selectPreview)?.status;
  const busy = status === 'waiting' || status === 'running';
  const ready = block === null && fps !== null;

  const preview = () => {
    if (busy) {
      workspaceStore.getState().cancelPreview();
    } else if (ready) {
      workspaceStore.getState().startPreview(time * fps);
    }
  };

  useShortcut(isP, preview);

  if (busy) {
    return (
      <Button variant="secondary" onClick={preview}>
        <X aria-hidden="true" size={13} strokeWidth={2} />
        {t('preview.cancel')}
      </Button>
    );
  }

  return (
    <Button variant="secondary" title={t('preview.hint')} disabled={!ready} onClick={preview}>
      <Eye aria-hidden="true" size={13} strokeWidth={2} />
      {t('preview.start')}
      <Kbd>P</Kbd>
    </Button>
  );
}
