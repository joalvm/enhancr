import { type AppearanceSettings, type AppSettings, defaultAppSettings } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../bridge/bridge';

export type SettingsState = { settings: AppSettings };

type SettingsActions = {
  load: () => Promise<void>;
  save: (settings: AppSettings) => Promise<void>;
};

export type SettingsStore = SettingsState & SettingsActions;

type Dependencies = {
  read: () => Promise<AppSettings>;
  write: (settings: AppSettings) => Promise<AppSettings>;
};

/** The user's preferences, as the main process keeps them. */
function createSettingsStore(dependencies: Dependencies): StoreApi<SettingsStore> {
  return createStore<SettingsStore>()((set) => ({
    settings: defaultAppSettings,

    load: async () => {
      try {
        set({ settings: await dependencies.read() });
      } catch {
        set({ settings: defaultAppSettings }); // the defaults are a complete configuration
      }
    },

    save: async (settings) => {
      set({ settings }); // shown at once; the main process validates what is kept

      try {
        set({ settings: await dependencies.write(settings) });
      } catch {
        // Rejected: what is on disk is the truth, so it is read back.
        set({ settings: await dependencies.read().catch(() => defaultAppSettings) });
      }
    },
  }));
}

export function selectSettings(state: SettingsState): AppSettings {
  return state.settings;
}

export function selectAppearance(state: SettingsState): AppearanceSettings {
  return state.settings.appearance;
}

export function selectOutputDir(state: SettingsState): string | null {
  return state.settings.paths.outputDir ?? null;
}

/** The user's preferences, as the main process keeps them. */
export const settingsStore = createSettingsStore({
  read: () => call<AppSettings>({ type: 'settings:get' }),
  write: (settings) => call<AppSettings>({ type: 'settings:set', settings }),
});
