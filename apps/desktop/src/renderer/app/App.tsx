import type { ThemeId } from '@contracts';
import { PreferencesApplication } from '@prefs';
import { type ReactNode, useCallback, useEffect } from 'react';
import { useStore } from 'zustand';
import { send } from '../bridge/bridge';
import { TitleBar } from '../chrome/titlebar/TitleBar';
import { ModelsDialog } from '../features/models';
import {
  BackToEditor,
  QueueProgress,
  QueueStrip,
  QueueView,
  useQueueOpen,
} from '../features/queue';
import { SettingsDialog } from '../features/settings';
import { SourceFacts, Workspace } from '../features/workspace';
import { type Overlay, overlayStore, selectOverlay } from '../shell/overlay-store';
import { selectAppearance, settingsStore } from '../shell/settings-store';
import { installEventPump } from './event-pump';

// One dialog per overlay, chosen from a typed table — no branching on which is open.
const DIALOGS = { models: ModelsDialog, settings: SettingsDialog } satisfies Record<
  Overlay,
  () => ReactNode
>;

/** The whole interface: one toolbar, the editor or the queue, and at most one dialog over it. */
export function App() {
  const overlay = useStore(overlayStore, selectOverlay);
  const appearance = useStore(settingsStore, selectAppearance);
  const queueOpen = useQueueOpen();
  const Dialog = overlay === null ? null : DIALOGS[overlay];

  const syncWindowAppearance = useCallback((theme: ThemeId) => {
    send({ type: 'app:setAppearance', theme });
  }, []);

  useEffect(() => {
    // Owns every subscription for as long as the app is open.
    void settingsStore.getState().load();

    return installEventPump();
  }, []);

  return (
    <PreferencesApplication appearance={appearance} onAppliedTheme={syncWindowAppearance}>
      {/* Clipped, not hidden: a hidden box still scrolls to whatever is focused inside it, and the
          whole interface would move aside for what overflows; nothing here is meant to scroll. */}
      <div data-part="app" className="flex h-full flex-col overflow-clip">
        {/* Inert while a dialog is up: keyboard and assistive technology stay in the dialog, as the pointer already does. */}
        <div inert={overlay !== null} className="flex h-full min-h-0 flex-col">
          <TitleBar>
            {queueOpen ? <BackToEditor /> : <SourceFacts />}
            <QueueProgress />
          </TitleBar>
          {/* The queue takes the editor's place while it is open; the editor keeps its chain in its store. */}
          {queueOpen ? (
            <QueueView />
          ) : (
            <Workspace>
              <QueueStrip />
            </Workspace>
          )}
        </div>
        {Dialog === null ? null : <Dialog />}
      </div>
    </PreferencesApplication>
  );
}
