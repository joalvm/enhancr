import { type JobState, jobStateSchema } from '@contracts';
import { create } from 'zustand';
import { call } from './bridge';

type JobsStore = {
  jobs: JobState[];
  loaded: boolean;
  load: () => Promise<void>;
  applyEvent: (raw: unknown) => void;
  dropJob: (id: string) => void;
};

export const useJobs = create<JobsStore>((set) => ({
  jobs: [],
  loaded: false,
  load: async () => {
    const raw = await call<unknown>({ type: 'jobs:list' });
    const parsed = jobStateSchema.array().safeParse(raw);
    if (parsed.success) set({ jobs: parsed.data, loaded: true });
  },
  applyEvent: (raw) => {
    const parsed = jobStateSchema.safeParse(raw);
    if (!parsed.success) return;
    set((prev) => ({
      jobs: [parsed.data, ...prev.jobs.filter((j) => j.spec.id !== parsed.data.spec.id)],
    }));
  },
  dropJob: (id) => {
    set((prev) => ({ jobs: prev.jobs.filter((j) => j.spec.id !== id) }));
  },
}));
