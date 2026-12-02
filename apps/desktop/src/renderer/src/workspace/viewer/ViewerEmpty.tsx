import { Film } from 'lucide-react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Button } from '../../components/ui/Button';
import { cn } from '../../components/ui/cn';
import { useOpenVideo } from '../hooks/use-open-video';
import { selectProbeFailed, selectSource } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

type ViewerEmptyProps = {
  dragging: boolean;
};

/** What the stage says with no picture on it: how to get one here, or why this one could not be shown. */
export function ViewerEmpty({ dragging }: ViewerEmptyProps) {
  const source = useStore(workspaceStore, selectSource);
  const probeFailed = useStore(workspaceStore, selectProbeFailed);
  const openVideo = useOpenVideo();

  // A video is on the stage that this window cannot show: it can still be queued.
  const loaded = source !== null;
  const title = !loaded
    ? msg.viewer.drop
    : probeFailed
      ? msg.viewer.probeFailed
      : msg.viewer.previewUnavailable;
  const hint = loaded ? msg.viewer.previewHint : msg.viewer.dropHint;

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
      <p className={cn('text-lg', dragging ? 'text-accent' : 'text-secondary')}>{title}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{hint}</p>
      <div className="mt-4">
        <Button onClick={() => void openVideo()}>{msg.viewer.browse}</Button>
      </div>
    </div>
  );
}
