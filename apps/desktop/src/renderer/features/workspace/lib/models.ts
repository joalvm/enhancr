import type { ModelCategory, ModelInfo } from '@contracts';
import { createI18n, type I18nInstance } from '@i18n';
import type { SelectEntry, SelectOption } from '@ui';
import { modelName, modelTag } from '../../../shell/model-label';

const DEFAULT_I18N = createI18n('en');

type Named = Pick<ModelInfo, 'id' | 'name' | 'installed'>;

function plainOption(model: Named, hint: string | undefined, i18n: I18nInstance): SelectOption {
  return {
    value: model.id,
    label: model.installed ? model.name : `${model.name} — ${i18n.t('common:notInstalled')}`,
    ...(hint === undefined ? {} : { hint }),
  };
}

function pickOption(model: ModelInfo, hint: string | undefined, i18n: I18nInstance): SelectOption {
  return {
    ...plainOption(model, hint, i18n),
    label: modelName(model, i18n),
    tag: modelTag(model, i18n),
  };
}

/**
 * The catalog's models of one kind as menu choices: the recommended ones by
 * what they are for, the rest apart under their own title. The one in use is
 * always among them. Each can say what it does for the picture on the stage.
 */
export function modelOptions(
  catalog: readonly ModelInfo[] | null,
  category: ModelCategory,
  current: string,
  hintOf?: (model: ModelInfo) => string | undefined,
  i18n: I18nInstance = DEFAULT_I18N,
): SelectEntry[] {
  const ofKind = (catalog ?? []).filter((model) => model.category === category);
  const picks: SelectEntry[] = ofKind
    .filter((model) => model.recommended)
    .map((model) => pickOption(model, hintOf?.(model), i18n));
  const rest: SelectEntry[] = ofKind
    .filter((model) => !model.recommended)
    .map((model) => plainOption(model, hintOf?.(model), i18n));
  const inUse: SelectEntry[] =
    current === '' || ofKind.some((model) => model.id === current)
      ? []
      : [plainOption({ id: current, name: current, installed: false }, undefined, i18n)];

  return rest.length === 0
    ? [...inUse, ...picks]
    : [...inUse, ...picks, { heading: i18n.t('models:others') }, ...rest];
}
