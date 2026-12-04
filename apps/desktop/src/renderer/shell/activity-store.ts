import type { JobState } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** How many finished jobs the speed of this machine is judged from. */
const KEPT = 8;
const STORAGE_KEY = 'enhancr.rates';

type Rate = { id: string; framesPerSecond: number };

export type ActivityState = {
  /** A job is on the graphics card right now. */
  busy: boolean;
  /** How fast the last finished jobs wrote frames, oldest first. */
  rates: readonly Rate[];
};

export type ActivityStore = ActivityState & {
  setBusy: (busy: boolean) => void;
  /** Remembers how fast a finished job went; a job already counted is not counted twice. */
  record: (job: JobState) => void;
};

function rateOf(job: JobState): number | null {
  const { startedAt, finishedAt, totalFrames } = job;

  if (job.status !== 'completed' || startedAt === null || finishedAt === null) {
    return null;
  }

  const seconds = (finishedAt - startedAt) / 1000;

  return totalFrames !== null && totalFrames > 0 && seconds > 1 ? totalFrames / seconds : null;
}

function readRates(): Rate[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');

    return Array.isArray(parsed) ? (parsed as Rate[]).slice(-KEPT) : [];
  } catch {
    return []; // a damaged memory of past speeds is only a worse estimate
  }
}

/** What the graphics card is doing, and how fast it has gone — for the estimates before a job starts. */
function createActivityStore(): StoreApi<ActivityStore> {
  return createStore<ActivityStore>()((set, get) => ({
    busy: false,
    rates: readRates(),
    setBusy: (busy) => {
      if (get().busy !== busy) {
        set({ busy });
      }
    },
    record: (job) => {
      const framesPerSecond = rateOf(job);

      if (framesPerSecond === null || get().rates.some((rate) => rate.id === job.spec.id)) {
        return;
      }

      const rates = [...get().rates, { id: job.spec.id, framesPerSecond }].slice(-KEPT);
      set({ rates });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
    },
  }));
}

export const activityStore = createActivityStore();

export function selectBusy(state: ActivityState): boolean {
  return state.busy;
}

/** Frames this machine writes per second, on average; null until a job has finished. */
export function selectFramesPerSecond(state: ActivityState): number | null {
  if (state.rates.length === 0) {
    return null;
  }

  return state.rates.reduce((sum, rate) => sum + rate.framesPerSecond, 0) / state.rates.length;
}
