import type { ModelCategory, ModelInfo } from '@contracts';
import { createI18n, type I18nInstance, type Locale } from '@i18n';
import { formatSize } from '../../media/format';
import { modelTag } from '../../shell/model-label';
import type { EngineBuild } from '../../shell/models-store';

const DEFAULT_I18N = createI18n('en');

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

export function buildView(
  model: ModelInfo,
  build: EngineBuild | undefined,
  i18n: I18nInstance = DEFAULT_I18N,
): BuildView {
  if (build?.state === 'building') {
    const label =
      build.phase === 'done'
        ? i18n.t('models:buildDone')
        : `${i18n.t(`models:phases.${build.phase}`)}…`;

    return { label, text: 'text-warning', canCompile: false, reason: null };
  }

  if (build?.state === 'failed') {
    return {
      label: i18n.t('models:buildFailed'),
      text: 'text-danger',
      canCompile: true,
      reason: build.reason,
    };
  }

  if (!model.installed) {
    return { label: i18n.t('models:missing'), text: 'text-faint', canCompile: false, reason: null };
  }

  if (model.engineReady) {
    return {
      label: i18n.t('models:engineReady'),
      text: 'text-success',
      canCompile: false,
      reason: null,
    };
  }

  return {
    label: i18n.t('models:engineMissing'),
    text: 'text-muted',
    canCompile: true,
    reason: null,
  };
}

/** The dot's color: ready, present but uncompiled, or absent. */
export function readiness(model: ModelInfo): 'success' | 'muted' | 'faint' {
  if (!model.installed) {
    return 'faint';
  }

  return model.engineReady ? 'success' : 'muted';
}

/** What names the model behind a row: its own name when it is for something, else only the scale its file says. */
function saidOf(model: ModelInfo, i18n: I18nInstance): string | null {
  if (model.recommended) {
    return modelTag(model, i18n);
  }

  return model.scale === null ? null : i18n.t('models:scale', { scale: model.scale });
}

/** The model behind a row, on one line: what names it, and how much room it takes. */
export function modelMeta(
  model: ModelInfo,
  i18n: I18nInstance = DEFAULT_I18N,
  locale: Locale = 'en',
): string {
  const size = model.sizeMb === null ? null : formatSize(model.sizeMb * 1e6, locale);

  return [saidOf(model, i18n), size].filter((part) => part !== null).join(' · ');
}

/** The groups the catalog is shown in. */
export const CATEGORIES: readonly ModelCategory[] = ['upscale', 'interpolate', 'restore'];
