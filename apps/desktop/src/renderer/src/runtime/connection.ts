import { create } from 'zustand';

type ConnectionStore = {
  connected: boolean;
  setConnected: (connected: boolean) => void;
};

export const useConnection = create<ConnectionStore>((set) => ({
  connected: false,
  setConnected: (connected) => set({ connected }),
}));
