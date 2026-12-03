import type { ModelInfo } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';

const DEFAULT_I18N = createI18n('en');

/** What a person calls a model: what it is for when the catalog says, else its own name. */
export function modelName(model: ModelInfo, i18n: I18nInstance = DEFAULT_I18N): string {
  return model.use === null ? model.name : i18n.t(`models:uses.${model.use}`);
}

/** The model behind a choice, short: its name and how much bigger it makes the picture. */
export function modelTag(model: ModelInfo, i18n: I18nInstance = DEFAULT_I18N): string {
  return model.scale === null
    ? model.name
    : i18n.t('models:tagged', { name: model.name, scale: model.scale });
}
