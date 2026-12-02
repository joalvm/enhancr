import { type ReactNode, useEffect } from 'react';
import { useStore } from 'zustand';
import { TitleBar } from '../chrome/titlebar/TitleBar';
import { ModelsDialog } from '../models/ModelsDialog';
import { SettingsDialog } from '../settings/SettingsDialog';
import { type Overlay, overlayStore, selectOverlay } from '../shell/overlay-store';
import { settingsStore } from '../shell/settings-store';
import { Workspace } from '../workspace/Workspace';
import { installEventPump } from './event-pump';

// One dialog per overlay, chosen from a typed table — no branching on which is open.
const DIALOGS = { models: ModelsDialog, settings: SettingsDialog } satisfies Record<
  Overlay,
  () => ReactNode
>;

/** The whole interface: one toolbar, one workspace, and at most one dialog over it. */
export function App() {
  const overlay = useStore(overlayStore, selectOverlay);
  const Dialog = overlay === null ? null : DIALOGS[overlay];

  useEffect(() => {
    // Owns every subscription for as long as the app is open.
    void settingsStore.getState().load();

    return installEventPump();
  }, []);

  return (
    <div data-part="app" className="flex h-full flex-col">
      {/* Inert while a dialog is up: keyboard and assistive technology stay in the dialog, as the pointer already does. */}
      <div inert={overlay !== null} className="flex h-full min-h-0 flex-col">
        <TitleBar />
        <Workspace />
      </div>
      {Dialog === null ? null : <Dialog />}
    </div>
  );
}
