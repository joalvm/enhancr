import type { RendererApi } from '@contracts';

/** The preload bridge — absent when the renderer runs in a plain browser. */
function bridge(): RendererApi | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  return window.enhancr;
}

/** Runs one contract command; the main process's reason comes back as the error's message. */
export async function call<T>(command: Parameters<RendererApi['invoke']>[0]): Promise<T> {
  const found = bridge();

  if (found === undefined) {
    throw new Error('The app is running outside its window');
  }

  const result = await found.invoke(command);

  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.data as T;
}

/** Subscribes to what the main process pushes; returns the unsubscribe. */
export function subscribeEvents(listener: Parameters<RendererApi['onEvent']>[0]): () => void {
  return bridge()?.onEvent(listener) ?? (() => undefined);
}

/** The absolute path of a file the user dropped on the window. */
export function droppedFilePath(file: File): string | undefined {
  return bridge()?.getPathForFile(file);
}

/** Sends a command whose answer nobody waits for; a refusal is left to the console. */
export function send(command: Parameters<RendererApi['invoke']>[0]): void {
  void call<unknown>(command).catch((error: unknown) =>
    console.warn('Command refused', command.type, error),
  );
}
