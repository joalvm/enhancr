import type { AppState, IpcEvent, QueueState } from '@contracts';
import { call, subscribeEvents } from '../bridge/bridge';
import { queueStore } from '../features/queue';
import { workspaceStore } from '../features/workspace';
import { activityStore } from '../shell/activity-store';
import { connectionStore } from '../shell/connection-store';
import { modelsStore } from '../shell/models-store';
import { systemStore } from '../shell/system-store';
import { windowStore } from '../shell/window-store';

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
  // Whether the queue is paused, and what happens when it runs dry, live in the main process.
  void call<QueueState>({ type: 'queue:getState' })
    .then((state) => queueStore.getState().setState(state))
    .catch((error: unknown) => console.warn('The queue state could not be read', error));

  return subscribeEvents((event) => {
    if (routeWork(event)) {
      syncBusy();

      return;
    }

    routeRest(event);
  });
}

/** Takes the events about logs, models, the window and the backend. */
function routeRest(event: IpcEvent): void {
  if (event.type === 'job:removed') {
    queueStore.getState().remove(event.id);
  } else if (event.type === 'job:log') {
    queueStore.getState().appendLog(event.id, event.line);
  } else if (event.type === 'engine:progress') {
    modelsStore.getState().buildProgress(event.buildId, event.phase);
  } else if (event.type === 'window:state') {
    windowStore.getState().set({ maximized: event.maximized });
  } else if (event.type === 'pipeline:status') {
    announce({ connected: event.connected, maximized: windowStore.getState().maximized });
  }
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

/** Takes the events about the queue and the preview; false for any other. */
function routeWork(event: IpcEvent): boolean {
  if (event.type === 'job:updated') {
    queueStore.getState().upsert(event.state);
    activityStore.getState().record(event.state);
  } else if (event.type === 'jobs:ordered') {
    queueStore.getState().applyOrder(event.ids);
  } else if (event.type === 'queue:state') {
    queueStore.getState().setState(event.state);
  } else if (event.type === 'preview:state') {
    workspaceStore.getState().setPreview(event.state);
  } else {
    return false;
  }

  return true;
}

/** Whether the graphics card is at work: a job of the queue, or a preview. */
function syncBusy(): void {
  const running = queueStore.getState().jobs.some((job) => job.status === 'running');
  const previewing = workspaceStore.getState().preview?.status === 'running';

  activityStore.getState().setBusy(running || previewing);
}

async function loadFromBackend(): Promise<void> {
  await Promise.all([
    systemStore.getState().load(),
    modelsStore.getState().load(),
    queueStore.getState().load(),
  ]);
  syncBusy();
}
