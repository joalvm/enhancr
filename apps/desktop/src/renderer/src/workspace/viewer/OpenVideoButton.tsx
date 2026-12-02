import { FolderOpen } from 'lucide-react';
import { msg } from '../../app/messages';
import { IconButton } from '../../components/ui/IconButton';
import { useOpenVideo } from '../hooks/use-open-video';

/** Puts another video on the stage; the chain under it stays as it was set. */
export function OpenVideoButton() {
  const openVideo = useOpenVideo();

  return (
    <IconButton label={msg.viewer.change} onClick={() => void openVideo()}>
      <FolderOpen size={14} strokeWidth={1.5} />
    </IconButton>
  );
}
