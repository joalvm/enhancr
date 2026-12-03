import { useCallback } from 'react';
import { call } from '../../../bridge/bridge';
import { workspaceStore } from '../workspace-store';

/** Asks for a video file and puts it on the stage; nothing changes if the dialog is dismissed. */
export function useOpenVideo(): () => Promise<void> {
  return useCallback(async () => {
    const path = await call<string | null>({ type: 'files:pickVideo' });

    if (path !== null) {
      await workspaceStore.getState().open(path);
    }
  }, []);
}
