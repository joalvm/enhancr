import { useStore } from 'zustand';
import { msg } from '../app/messages';
import { modelsStore, selectCatalog } from '../shell/models-store';
import { CATEGORIES } from './lib';
import { ModelGroup } from './ModelGroup';

/** The catalog by kind, or the one line that says it is on its way. */
export function ModelsList() {
  const catalog = useStore(modelsStore, selectCatalog);

  if (catalog === null) {
    return <p className="py-10 text-center text-sm text-muted">{msg.models.loading}</p>;
  }

  return (
    <div data-part="models-list" className="mt-4">
      {CATEGORIES.map((category) => (
        <ModelGroup key={category} category={category} />
      ))}
    </div>
  );
}
