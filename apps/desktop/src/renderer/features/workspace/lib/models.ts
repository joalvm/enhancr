import type { ModelCategory, ModelInfo, ModelUse } from '@contracts';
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

/** How much bigger a resolution step can make the picture, as the Scale choice offers it. */
export const SCALES = [2, 4] as const;

/**
 * The model that makes the picture the given times bigger for the same kind of
 * video: a recommended installed one first, then any installed, then any listed.
 */
export function scaledModel(
  catalog: readonly ModelInfo[] | null,
  use: ModelUse | null,
  scale: number,
): ModelInfo | undefined {
  const like = (catalog ?? []).filter(
    (model) =>
      model.category === 'upscale' && model.scale === scale && (use === null || model.use === use),
  );

  return (
    like.find((model) => model.recommended && model.installed) ??
    like.find((model) => model.installed) ??
    like[0]
  );
}
