import type { IpcCommand, IpcEvent, IpcResult, RendererApi } from '@contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installEventPump } from '../../../src/renderer/src/app/event-pump';
import { connectionStore } from '../../../src/renderer/src/shell/connection-store';
import { windowStore } from '../../../src/renderer/src/shell/window-store';

/** Lets what was started run before the next line. */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

type Bridge = {
  /** What the renderer asked for, in order. */
  asked: IpcCommand[];
  push: (event: IpcEvent) => void;
};

/**
 * The preload bridge as the app's window would carry it. `onArrive` is called
 * the moment the renderer subscribes — as a push that was already on its way.
 */
function installBridge(
  state: unknown,
  onArrive?: (push: (event: IpcEvent) => void) => void,
): Bridge {
  const asked: IpcCommand[] = [];
  let listener: ((event: IpcEvent) => void) | undefined;

  const api: RendererApi = {
    invoke: async (command: IpcCommand): Promise<IpcResult> => {
      asked.push(command);
      // The answer takes a round trip: anything may arrive before it does.
      await settle();

      if (command.type === 'app:getState') {
        return { ok: true, data: state };
      }

      return command.type === 'models:list' || command.type === 'jobs:list'
        ? { ok: true, data: [] }
        : { ok: true, data: null };
    },
    onEvent: (next: (event: IpcEvent) => void) => {
      listener = next;
      onArrive?.((event: IpcEvent) => next(event));

      return () => {
        listener = undefined;
      };
    },
    getPathForFile: () => '',
  };

  Object.defineProperty(globalThis, 'window', {
    value: { enhancr: api },
    configurable: true,
    writable: true,
  });

  return {
    asked,
    push: (event: IpcEvent) => listener?.(event),
  };
}

afterEach(() => {
  connectionStore.getState().set(false);
  windowStore.getState().set({ maximized: false });
  Reflect.deleteProperty(globalThis, 'window');
});

describe('the app state on start', () => {
  it('is asked for, and the answer counts even when a push was already on its way', async () => {
    const bridge = installBridge({ connected: true, maximized: true }, (push) =>
      push({ type: 'window:state', maximized: false }),
    );

    installEventPump();
    await settle();
    await settle();

    expect(connectionStore.getState().connected).toBe(true);
    expect(windowStore.getState().maximized).toBe(true);
    expect(bridge.asked.map((command) => command.type)).toContain('models:list');
  });

  it('is not asked for where there is no bridge to ask', async () => {
    Reflect.deleteProperty(globalThis, 'window');
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    installEventPump();
    await settle();
    await settle();

    expect(connectionStore.getState().connected).toBe(false);
    expect(warned).toHaveBeenCalled();
    warned.mockRestore();
  });
});

describe('the app state as it changes', () => {
  it('a backend that comes back is news: everything it serves is read again', async () => {
    const bridge = installBridge({ connected: false, maximized: false });

    installEventPump();
    await settle();
    await settle();
    expect(bridge.asked.map((command) => command.type)).not.toContain('models:list');

    bridge.push({ type: 'pipeline:status', connected: true });
    await settle();
    await settle();

    expect(connectionStore.getState().connected).toBe(true);
    expect(bridge.asked.filter((command) => command.type === 'models:list')).toHaveLength(1);
  });

  it('being told the backend is still there is not news', async () => {
    const bridge = installBridge({ connected: false, maximized: false });

    installEventPump();
    await settle();
    await settle();

    bridge.push({ type: 'pipeline:status', connected: true });
    bridge.push({ type: 'pipeline:status', connected: true });
    await settle();
    await settle();

    expect(bridge.asked.filter((command) => command.type === 'jobs:list')).toHaveLength(1);
  });

  it('a backend that goes away is shown as gone', async () => {
    const bridge = installBridge({ connected: true, maximized: false });

    installEventPump();
    await settle();
    await settle();

    bridge.push({ type: 'pipeline:status', connected: false });
    await settle();

    expect(connectionStore.getState().connected).toBe(false);
  });
});
