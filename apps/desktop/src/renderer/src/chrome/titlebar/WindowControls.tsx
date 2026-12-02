import { Copy, Minus, Square, X } from 'lucide-react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { send } from '../../bridge/bridge';
import { CaptionButton } from '../../components/ui/CaptionButton';
import { selectMaximized, windowStore } from '../../shell/window-store';

/** The system's own three buttons, drawn here because the window has no frame. */
export function WindowControls() {
  const maximized = useStore(windowStore, selectMaximized);

  return (
    <div data-part="window-controls" className="flex h-full shrink-0 items-stretch">
      <CaptionButton
        label={msg.titlebar.minimize}
        onClick={() => send({ type: 'window:minimize' })}
      >
        <Minus size={14} strokeWidth={1.5} />
      </CaptionButton>
      <CaptionButton
        label={maximized ? msg.titlebar.restore : msg.titlebar.maximize}
        onClick={() => send({ type: 'window:maximizeToggle' })}
      >
        {maximized ? <Copy size={12} strokeWidth={1.5} /> : <Square size={11} strokeWidth={1.5} />}
      </CaptionButton>
      <CaptionButton
        label={msg.titlebar.close}
        tone="close"
        onClick={() => send({ type: 'window:close' })}
      >
        <X size={14} strokeWidth={1.5} />
      </CaptionButton>
    </div>
  );
}
