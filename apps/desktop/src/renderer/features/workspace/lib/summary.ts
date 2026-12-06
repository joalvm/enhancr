import type { ModelInfo, UpscaleStep } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import { dimensionsOf, type Facts } from './facts';
import { passes } from './output-size';
import { after } from './stages';

const DEFAULT_I18N = createI18n('en');

/** What a resolution model does to the picture coming into the step, for the menu to say under its name. */
export function upscaleEffect(
  step: UpscaleStep,
  before: Facts,
  model: ModelInfo,
  i18n: I18nInstance = DEFAULT_I18N,
): string | undefined {
  if (step.size !== undefined) {
    const times = passes(before.width, before.height, model.scale, step.size);

    // Every model reaches the size asked; what sets them apart is how many passes it takes.
    if (times === null) {
      return undefined;
    }

    return i18n.t(times === 1 ? 'workspace:step.onePass' : 'workspace:step.twoPasses');
  }

  if (model.scale === null) {
    return i18n.t('workspace:step.sizeByModel');
  }

  const size = dimensionsOf(after(step, before, model));

  return size === null
    ? i18n.t('workspace:step.bigger', { scale: model.scale })
    : i18n.t('workspace:upscale.makesIt', { size });
}
