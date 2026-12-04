import type {
  FrameRange,
  JobSpec,
  JobStep,
  OutputSettings,
  PreviewState,
  VideoProbe,
} from '@contracts';
import type { PictureZoom } from '@ui';

/** What the stage shows: the video as it is, cut against the preview, or the preview alone. */
export type ViewMode = 'original' | 'compare' | 'result';

export const PRESET_IDS = ['vhs', 'uhd', 'smooth', 'anime'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export type WorkspaceSlice = {
  /** The video on the stage; null until one is loaded. */
  source: string | null;
  probe: VideoProbe | null;
  /** True when the backend could not read the loaded video: it still can be queued. */
  probeFailed: boolean;
  /** The chain, in render order. */
  steps: JobStep[];
  /** Steps switched off: kept in the chain, left out of what runs. */
  off: readonly string[];
  /** Steps whose settings are showing. */
  opened: readonly string[];
  /** The preset the chain came from, until anything in it is changed. */
  preset: PresetId | null;
  output: OutputSettings;
  preview: PreviewState | null;
  view: ViewMode;
  /** Where the comparison is cut, from 0 (all result) to 1 (all original). */
  split: number;
  zoom: PictureZoom;
};

function initialOutput(): OutputSettings {
  return {
    directory: null,
    container: 'mkv',
    videoCodec: 'auto',
    quality: 18,
    hardwareEncoder: true,
  };
}

export function initialWorkspaceSlice(): WorkspaceSlice {
  return {
    source: null,
    probe: null,
    probeFailed: false,
    steps: [],
    off: [],
    opened: [],
    preset: null,
    output: initialOutput(),
    preview: null,
    view: 'original',
    split: 0.5,
    zoom: 'fit',
  };
}

export type ChainActions = {
  add: (step: JobStep) => void;
  remove: (id: string) => void;
  move: (id: string, offset: -1 | 1) => void;
  /** Puts the steps in the given order — a drag of one of them. */
  order: (ids: readonly string[]) => void;
  patch: (id: string, change: (step: JobStep) => JobStep) => void;
  setOn: (id: string, on: boolean) => void;
  toggleOpen: (id: string) => void;
  applyPreset: (preset: PresetId, steps: JobStep[]) => void;
  setOutput: (change: (output: OutputSettings) => OutputSettings) => void;
};

export type ViewActions = {
  setView: (view: ViewMode) => void;
  setSplit: (split: number) => void;
  setZoom: (zoom: PictureZoom) => void;
  /** What the main process says about the preview. */
  setPreview: (preview: PreviewState | null) => void;
  /** Renders a few seconds of the chain from the given frame of the source. */
  startPreview: (frame: number) => void;
  cancelPreview: () => void;
};

export type RunActions = {
  open: (path: string) => Promise<void>;
  /** Reads the video on the stage again if it has not been read yet — for when the backend was not ready. */
  refresh: () => void;
  /** Takes a queued job's video and recipe back into the editor. */
  load: (spec: JobSpec) => Promise<void>;
  /** Hands the chain to the queue; `start` also sets the queue going. */
  submit: (start: boolean) => Promise<boolean>;
};

export type WorkspaceActions = ChainActions & ViewActions & RunActions;

export type WorkspaceDeps = {
  probe: (path: string) => Promise<VideoProbe>;
  createJob: (spec: JobSpec, start: boolean) => Promise<unknown>;
  startPreview: (spec: Omit<JobSpec, 'preview'>, range: FrameRange) => Promise<unknown>;
  cancelPreview: () => Promise<unknown>;
};
