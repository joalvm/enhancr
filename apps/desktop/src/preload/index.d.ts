import type { RendererApi } from '@contracts';

declare global {
  interface Window {
    enhancr: RendererApi;
  }
}
