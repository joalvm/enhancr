import { framesOf } from '../../../media/format';
import { previewRange } from '../lib/preview';
import { blockOfVideo } from '../lib/submit-block';
import type { ViewActions, WorkspaceDeps } from '../workspace.slice';
import type { GetState, SetState } from './store-api';

function warn(what: string): (error: unknown) => void {
  return (error) => console.warn(what, error);
}

/** What the stage shows, and the preview that gives it something besides the original. */
export function viewActions(set: SetState, get: GetState, deps: WorkspaceDeps): ViewActions {
  return {
    setView: (view) => {
      // There is nothing to compare against until a preview is ready.
      if (view === 'original' || get().preview?.status === 'ready') {
        set({ view });
      }
    },

    setSplit: (split) => set({ split: Math.min(1, Math.max(0, split)) }),
    setZoom: (zoom) => set({ zoom }),

    setPreview: (preview) => {
      const ready = preview?.status === 'ready';
      const wasReady = get().preview?.status === 'ready' && get().preview?.id === preview?.id;
      let view = get().view;

      if (!ready) {
        view = 'original';
      } else if (!wasReady) {
        view = 'compare'; // a preview that just landed is there to be compared
      }

      set({ preview, view });
    },

    startPreview: (frame) => {
      const { source, probe, steps, output } = get();
      const total = probe === null ? null : framesOf(probe);
      const fps = probe?.fps ?? null;

      const blocked = blockOfVideo(probe, steps, true) !== null;

      if (source === null || total === null || fps === null || blocked) {
        return;
      }

      const range = previewRange(frame, total, fps);

      if (range === null) {
        return;
      }

      // The chain goes as it stands: only the options that are on are in it.
      const spec = {
        id: crypto.randomUUID(),
        inputPath: source,
        output,
        steps,
        createdAt: Date.now(),
      };

      void deps.startPreview(spec, range).catch(warn('The preview was refused'));
    },

    cancelPreview: () => {
      void deps.cancelPreview().catch(warn('The preview could not be cancelled'));
    },
  };
}
