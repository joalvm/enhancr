import type { ModelInfo } from '@contracts';
import { msg } from '../app/messages';

/** What a person calls a model: what it is for when the catalog says, else its own name. */
export function modelName(model: ModelInfo): string {
  return model.use === null ? model.name : msg.models.uses[model.use];
}

/** The model behind a choice, short: its name and how much bigger it makes the picture. */
export function modelTag(model: ModelInfo): string {
  return model.scale === null ? model.name : msg.models.tagged(model.name, model.scale);
}
