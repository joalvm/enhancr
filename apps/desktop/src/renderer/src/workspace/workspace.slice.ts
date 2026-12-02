import type { JobSpec, JobStep, OutputSettings, VideoProbe } from '@contracts';

export type WorkspaceSlice = {
  /** The video on the stage; null until one is loaded. */
  source: string | null;
  probe: VideoProbe | null;
  /** True when the backend could not read the loaded video: it still can be queued. */
  probeFailed: boolean;
  /** The chain, in render order. */
  steps: JobStep[];
  output: OutputSettings;
};

export function initialOutput(): OutputSettings {
  return {
    directory: null,
    container: 'mkv',
    videoCodec: 'auto',
    quality: 18,
    hardwareEncoder: true,
  };
}

export function initialWorkspaceSlice(): WorkspaceSlice {
  return { source: null, probe: null, probeFailed: false, steps: [], output: initialOutput() };
}

export type WorkspaceActions = {
  open: (path: string) => Promise<void>;
  /** Reads the video on the stage again if it has not been read yet — for when the backend was not ready. */
  refresh: () => void;
  add: (step: JobStep) => void;
  remove: (id: string) => void;
  move: (id: string, offset: -1 | 1) => void;
  patch: (id: string, change: (step: JobStep) => JobStep) => void;
  setOutput: (change: (output: OutputSettings) => OutputSettings) => void;
  submit: () => Promise<boolean>;
};

export type WorkspaceDeps = {
  probe: (path: string) => Promise<VideoProbe>;
  createJob: (spec: JobSpec) => Promise<unknown>;
};
