import type { IpcCommand, IpcEvent, RendererApi } from '@contracts';

/**
 * Typed accessor over the preload bridge with a hard fallback for running
 * the renderer standalone in a plain browser (dev affordance).
 */
export function getBridge(): RendererApi | null {
  if (typeof window === 'undefined') return null;
  return window.enhancr ?? null;
}

export async function call<T>(command: IpcCommand): Promise<T> {
  const bridge = getBridge();
  if (bridge === null) {
    throw new Error('Bridge unavailable — app is running outside Electron');
  }

  const result = await bridge.invoke(command);
  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.data as T;
}

export function subscribeEvents(listener: (event: IpcEvent) => void): () => void {
  const bridge = getBridge();
  if (bridge === null) return () => undefined;
  return bridge.onEvent(listener);
}
