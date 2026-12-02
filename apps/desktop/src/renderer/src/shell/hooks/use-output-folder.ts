import { useCallback } from 'react';
import { useStore } from 'zustand';
import { call } from '../../bridge/bridge';
import { selectOutputDir, settingsStore } from '../settings-store';

/** Where finished videos land: the folder, how to choose another one, how to open it. */
export function useOutputFolder(): {
  folder: string | null;
  change: () => Promise<void>;
  open: () => Promise<unknown>;
} {
  const folder = useStore(settingsStore, selectOutputDir);

  const change = useCallback(async () => {
    const picked = await call<string | null>({ type: 'files:pickDirectory' });

    if (picked !== null) {
      const current = settingsStore.getState().settings;

      await settingsStore
        .getState()
        .save({ ...current, paths: { ...current.paths, outputDir: picked } });
    }
  }, []);

  const open = useCallback(
    () => call<unknown>({ type: 'shell:openFolder', folder: 'outputs' }),
    [],
  );

  return { folder, change, open };
}
