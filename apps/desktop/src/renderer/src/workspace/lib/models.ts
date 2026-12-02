import type { ModelCategory, ModelInfo } from '@contracts';
import { msg } from '../../app/messages';
import type { SelectEntry, SelectOption } from '../../components/ui/lib/select-groups';
import { modelName, modelTag } from '../../models/model-label';

type Named = Pick<ModelInfo, 'id' | 'name' | 'installed'>;

function plainOption(model: Named, hint: string | undefined): SelectOption {
  return {
    value: model.id,
    label: model.installed ? model.name : `${model.name} — ${msg.common.notInstalled}`,
    ...(hint === undefined ? {} : { hint }),
  };
}

function pickOption(model: ModelInfo, hint: string | undefined): SelectOption {
  return { ...plainOption(model, hint), label: modelName(model), tag: modelTag(model) };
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
): SelectEntry[] {
  const ofKind = (catalog ?? []).filter((model) => model.category === category);
  const picks: SelectEntry[] = ofKind
    .filter((model) => model.recommended)
    .map((model) => pickOption(model, hintOf?.(model)));
  const rest: SelectEntry[] = ofKind
    .filter((model) => !model.recommended)
    .map((model) => plainOption(model, hintOf?.(model)));
  const inUse: SelectEntry[] =
    current === '' || ofKind.some((model) => model.id === current)
      ? []
      : [plainOption({ id: current, name: current, installed: false }, undefined)];

  return rest.length === 0
    ? [...inUse, ...picks]
    : [...inUse, ...picks, { heading: msg.models.others }, ...rest];
}
