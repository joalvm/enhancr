import { useMessages } from '@i18n';
import { CaptionButton } from '@ui';
import { Copy, Minus, Square, X } from 'lucide-react';
import { useStore } from 'zustand';
import { send } from '../../bridge/bridge';
import { selectMaximized, windowStore } from '../../shell/window-store';

/** The system's own three buttons, drawn here because the window has no frame. */
export function WindowControls() {
  const { t } = useMessages('shell');
  const maximized = useStore(windowStore, selectMaximized);

  return (
    <div data-part="window-controls" className="flex h-full shrink-0 items-stretch">
      <CaptionButton
        label={t('titlebar.minimize')}
        onClick={() => send({ type: 'window:minimize' })}
      >
        <Minus size={14} strokeWidth={1.5} />
      </CaptionButton>
      <CaptionButton
        label={maximized ? t('titlebar.restore') : t('titlebar.maximize')}
        onClick={() => send({ type: 'window:maximizeToggle' })}
      >
        {maximized ? <Copy size={12} strokeWidth={1.5} /> : <Square size={11} strokeWidth={1.5} />}
      </CaptionButton>
      <CaptionButton
        label={t('titlebar.close')}
        tone="close"
        onClick={() => send({ type: 'window:close' })}
      >
        <X size={14} strokeWidth={1.5} />
      </CaptionButton>
    </div>
  );
}
