import type { AppState } from '@contracts';
import { call, subscribeEvents } from '../bridge/bridge';
import { queueStore } from '../queue/queue-store';
import { connectionStore } from '../shell/connection-store';
import { modelsStore } from '../shell/models-store';
import { systemStore } from '../shell/system-store';
import { windowStore } from '../shell/window-store';
import { workspaceStore } from '../workspace/workspace-store';

/**
 * Routes what the main process pushes to the store that owns it, and loads
 * what the backend serves each time it comes back.
 */
export function installEventPump(): () => void {
  // The main process announced itself before anyone could hear it, so it is asked. The answer
  // always counts: anything pushed before it arrives is older than it, and anything newer
  // arrives after it — the channel keeps its order.
  void call<AppState>({ type: 'app:getState' })
    .then(announce)
    .catch((error: unknown) => console.warn('The app state could not be read', error));

  return subscribeEvents((event) => {
    if (event.type === 'job:updated') {
      queueStore.getState().upsert(event.state);

      return;
    }

    if (event.type === 'job:removed') {
      queueStore.getState().remove(event.id);

      return;
    }

    if (event.type === 'job:log') {
      queueStore.getState().appendLog(event.id, event.line);

      return;
    }

    if (event.type === 'engine:progress') {
      modelsStore.getState().buildProgress(event.buildId, event.phase);

      return;
    }

    if (event.type === 'window:state') {
      windowStore.getState().set({ maximized: event.maximized });

      return;
    }

    announce({ connected: event.connected, maximized: windowStore.getState().maximized });
  });
}

function announce(state: AppState): void {
  const wasConnected = connectionStore.getState().connected;

  windowStore.getState().set({ maximized: state.maximized });
  connectionStore.getState().set(state.connected);

  // Only the backend coming back is news; being told it is still there asks for nothing.
  if (state.connected && !wasConnected) {
    // A video opened while the backend was starting was refused: it gets its reading now.
    workspaceStore.getState().refresh();
    void loadFromBackend();
  }
}

async function loadFromBackend(): Promise<void> {
  await Promise.all([
    systemStore.getState().load(),
    modelsStore.getState().load(),
    queueStore.getState().load(),
  ]);
}
