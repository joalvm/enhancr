import { type AppSettings, defaultAppSettings } from '@contracts';
import { create } from 'zustand';
import { call } from './bridge';

type SettingsStore = {
  settings: AppSettings;
  load: () => Promise<void>;
  save: (settings: AppSettings) => Promise<void>;
};

export const useSettings = create<SettingsStore>((set) => ({
  settings: defaultAppSettings,
  load: async () => {
    try {
      set({ settings: await call<AppSettings>({ type: 'settings:get' }) });
    } catch {
      // keep defaults when the bridge is absent (standalone renderer)
    }
  },
  save: async (settings) => {
    set({ settings });
    await call({ type: 'settings:set', settings });
  },
}));
