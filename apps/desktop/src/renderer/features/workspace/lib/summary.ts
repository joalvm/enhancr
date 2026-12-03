import type { ModelInfo, UpscaleStep } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import { after, dimensionsOf, type Facts } from './stages';

const DEFAULT_I18N = createI18n('en');

/** What a resolution model does to the picture coming into the step, for the menu to say under its name. */
export function upscaleEffect(
  step: UpscaleStep,
  before: Facts,
  model: ModelInfo,
  i18n: I18nInstance = DEFAULT_I18N,
): string {
  if (model.scale === null) {
    return i18n.t('workspace:step.sizeByModel');
  }

  const size = dimensionsOf(after(step, before, model));

  return size === null
    ? i18n.t('workspace:step.bigger', { scale: model.scale })
    : i18n.t('workspace:upscale.makesIt', { size });
}
