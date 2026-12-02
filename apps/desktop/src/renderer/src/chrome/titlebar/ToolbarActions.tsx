import { Boxes, SlidersHorizontal } from 'lucide-react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Button } from '../../components/ui/Button';
import { overlayStore, selectShow } from '../../shell/overlay-store';

/** The two things that are not about this video: the models on this machine, and how the app works. */
export function ToolbarActions() {
  const show = useStore(overlayStore, selectShow);

  return (
    <div data-part="toolbar-actions" className="flex shrink-0 items-center gap-0.5">
      <Button variant="ghost" onClick={() => show('models')}>
        <Boxes size={13} strokeWidth={1.5} />
        {msg.titlebar.models}
      </Button>
      <Button variant="ghost" onClick={() => show('settings')}>
        <SlidersHorizontal size={13} strokeWidth={1.5} />
        {msg.titlebar.settings}
      </Button>
    </div>
  );
}
