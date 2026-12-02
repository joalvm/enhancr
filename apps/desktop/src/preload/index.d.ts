import type { RendererApi } from '@contracts';

declare global {
  interface Window {
    /** Absent when the renderer runs in a plain browser, without its preload. */
    enhancr?: RendererApi;
  }
}
