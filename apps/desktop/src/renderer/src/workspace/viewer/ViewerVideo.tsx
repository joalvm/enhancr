import { useStore } from 'zustand';
import { Video } from '../../components/ui/Video';
import { basename, mediaUrl } from '../../media/format';
import { usePlayer } from '../hooks/use-player';
import { selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** The picture, fitted inside the stage without ever being cropped or stretched. */
export function ViewerVideo() {
  const source = useStore(workspaceStore, selectSource);
  const { attach } = usePlayer();

  return (
    <div data-part="viewer-stage" className="relative min-h-0 flex-1">
      {/* Another video is another element: it starts from its first frame with nothing left over. */}
      <Video key={source ?? ''} src={source === null ? null : mediaUrl(source)} attach={attach} />
      <span className="sr-only">{source === null ? '' : basename(source)}</span>
    </div>
  );
}
