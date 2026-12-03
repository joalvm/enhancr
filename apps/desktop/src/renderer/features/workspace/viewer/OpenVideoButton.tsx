import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { FolderOpen } from 'lucide-react';
import { useOpenVideo } from '../hooks/use-open-video';

/** Puts another video on the stage; the chain under it stays as it was set. */
export function OpenVideoButton() {
  const { t } = useMessages('workspace');
  const openVideo = useOpenVideo();

  return (
    <IconButton label={t('viewer.change')} onClick={() => void openVideo()}>
      <FolderOpen size={14} strokeWidth={1.5} />
    </IconButton>
  );
}
