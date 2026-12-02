import type { JobStep, OutputSettings, VideoProbe } from '@contracts';
import { blockOf, type SubmitBlock } from './lib/steps';
import type { WorkspaceActions, WorkspaceSlice } from './workspace.slice';

const NO_STEPS: readonly JobStep[] = [];

export function selectSource(state: WorkspaceSlice): string | null {
  return state.source;
}

export function selectHasSource(state: WorkspaceSlice): boolean {
  return state.source !== null;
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

export function selectSteps(state: WorkspaceSlice): readonly JobStep[] {
  return state.steps.length === 0 ? NO_STEPS : state.steps;
}

export function selectStepCount(state: WorkspaceSlice): number {
  return state.steps.length;
}

export function selectOutput(state: WorkspaceSlice): OutputSettings {
  return state.output;
}

/** What keeps the chain from being queued — to say it beside the button — and null when it is ready. */
export function selectSubmitBlock(state: WorkspaceSlice): SubmitBlock | null {
  return blockOf(state.steps, state.source !== null);
}

export function selectStepFor(id: string): (state: WorkspaceSlice) => JobStep | undefined {
  return (state) => state.steps.find((step) => step.id === id);
}

export function selectOpenVideo(state: WorkspaceActions): WorkspaceActions['open'] {
  return state.open;
}

export function selectAddStep(state: WorkspaceActions): WorkspaceActions['add'] {
  return state.add;
}

export function selectRemoveStep(state: WorkspaceActions): WorkspaceActions['remove'] {
  return state.remove;
}

export function selectMoveStep(state: WorkspaceActions): WorkspaceActions['move'] {
  return state.move;
}

export function selectPatchOutput(state: WorkspaceActions): WorkspaceActions['setOutput'] {
  return state.setOutput;
}

export function selectSubmit(state: WorkspaceActions): WorkspaceActions['submit'] {
  return state.submit;
}
