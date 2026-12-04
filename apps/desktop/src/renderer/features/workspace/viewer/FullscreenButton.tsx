import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { Maximize } from 'lucide-react';

/** The viewer over the whole screen, and back. */
export function FullscreenButton() {
  const { t } = useMessages('workspace');

  const toggle = () => {
    if (document.fullscreenElement !== null) {
      void document.exitFullscreen();
      return;
    }

    void document.querySelector<HTMLElement>('[data-part="viewer"]')?.requestFullscreen();
  };

  return (
    <IconButton look="transport" label={t('viewer.fullscreen')} onClick={toggle}>
      <Maximize aria-hidden="true" size={15} strokeWidth={1.75} />
    </IconButton>
  );
}
