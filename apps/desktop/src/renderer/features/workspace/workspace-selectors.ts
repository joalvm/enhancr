import type { JobStep, OptionKind, OutputSettings, PreviewState, VideoProbe } from '@contracts';
import type { PictureZoom } from '@ui';
import { framesOf } from '../../media/format';
import { optionOf } from './lib/option-list';
import type { OptionStep } from './lib/steps';
import { blockOfVideo, type SubmitBlock } from './lib/submit-block';
import type { PresetId, ViewMode, WorkspaceSlice } from './workspace.slice';

const NO_STEPS: readonly JobStep[] = [];

export function selectSource(state: WorkspaceSlice): string | null {
  return state.source;
}

export function selectProbe(state: WorkspaceSlice): VideoProbe | null {
  return state.probe;
}

export function selectProbeFailed(state: WorkspaceSlice): boolean {
  return state.probeFailed;
}

/** Frame rate of the video on the stage; null until the backend has read it. */
export function selectFps(state: WorkspaceSlice): number | null {
  return state.probe?.fps ?? null;
}

/** How many frames the video on the stage has; null until it is known. */
export function selectFrameCount(state: WorkspaceSlice): number | null {
  return state.probe === null ? null : framesOf(state.probe);
}

export function selectSteps(state: WorkspaceSlice): readonly JobStep[] {
  return state.steps.length === 0 ? NO_STEPS : state.steps;
}

export function selectStepCount(state: WorkspaceSlice): number {
  return state.steps.length;
}

/** The step an option holds, or nothing while it is turned off. */
export function selectOption<K extends OptionKind>(
  kind: K,
): (state: WorkspaceSlice) => OptionStep<K> | undefined {
  return (state) => optionOf(state.steps, kind);
}

export function selectIsOpen(kind: OptionKind): (state: WorkspaceSlice) => boolean {
  return (state) => state.opened.includes(kind);
}

export function selectPreset(state: WorkspaceSlice): PresetId | null {
  return state.preset;
}

export function selectOutput(state: WorkspaceSlice): OutputSettings {
  return state.output;
}

export function selectPreview(state: WorkspaceSlice): PreviewState | null {
  return state.preview;
}

export function selectView(state: WorkspaceSlice): ViewMode {
  return state.view;
}

export function selectSplit(state: WorkspaceSlice): number {
  return state.split;
}

export function selectZoom(state: WorkspaceSlice): PictureZoom {
  return state.zoom;
}

/** What keeps the chain from being queued — to say it beside the buttons — and null when it is ready. */
export function selectSubmitBlock(state: WorkspaceSlice): SubmitBlock | null {
  return blockOfVideo(state.probe, state.steps, state.source !== null);
}
