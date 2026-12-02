import type { ModelCategory, ModelInfo } from '@contracts';
import { msg } from '../app/messages';
import { formatSize } from '../media/format';
import type { EngineBuild } from '../shell/models-store';
import { modelTag } from './model-label';

/** How a model's engine stands, in words. */
export type BuildView = {
  /** The state's name; null when only the button needs to show. */
  label: string | null;
  /** The text color class of the label, as a full utility name. */
  text: string;
  /** Whether compiling is offered. */
  canCompile: boolean;
  /** Why the last compile failed, for the tooltip. */
  reason: string | null;
};

export function buildView(model: ModelInfo, build: EngineBuild | undefined): BuildView {
  if (build?.state === 'building') {
    const label =
      build.phase === 'done' ? msg.models.buildDone : `${msg.models.phases[build.phase]}…`;

    return { label, text: 'text-warning', canCompile: false, reason: null };
  }

  if (build?.state === 'failed') {
    return {
      label: msg.models.buildFailed,
      text: 'text-danger',
      canCompile: true,
      reason: build.reason,
    };
  }

  if (!model.installed) {
    return { label: msg.models.missing, text: 'text-faint', canCompile: false, reason: null };
  }

  if (model.engineReady) {
    return { label: msg.models.engineReady, text: 'text-success', canCompile: false, reason: null };
  }

  return { label: msg.models.engineMissing, text: 'text-muted', canCompile: true, reason: null };
}

/** The dot's color: ready, present but uncompiled, or absent. */
export function readiness(model: ModelInfo): 'success' | 'muted' | 'faint' {
  if (!model.installed) {
    return 'faint';
  }

  return model.engineReady ? 'success' : 'muted';
}

/** What names the model behind a row: its own name when it is for something, else only the scale its file says. */
function saidOf(model: ModelInfo): string | null {
  if (model.recommended) {
    return modelTag(model);
  }

  return model.scale === null ? null : msg.models.scale(model.scale);
}

/** The model behind a row, on one line: what names it, and how much room it takes. */
export function modelMeta(model: ModelInfo): string {
  const size = model.sizeMb === null ? null : formatSize(model.sizeMb * 1e6);

  return [saidOf(model), size].filter((part) => part !== null).join(' · ');
}

/** The groups the catalog is shown in. */
export const CATEGORIES: readonly ModelCategory[] = ['upscale', 'interpolate', 'restore'];
