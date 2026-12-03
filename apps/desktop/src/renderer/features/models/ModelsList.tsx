import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../shell/models-store';
import { CATEGORIES } from './lib';
import { ModelGroup } from './ModelGroup';

/** The catalog by kind, or the one line that says it is on its way. */
export function ModelsList() {
  const { t } = useMessages('models');
  const catalog = useStore(modelsStore, selectCatalog);

  if (catalog === null) {
    return <p className="py-10 text-center text-sm text-muted">{t('loading')}</p>;
  }

  return (
    <div data-part="models-list" className="mt-4">
      {CATEGORIES.map((category) => (
        <ModelGroup key={category} category={category} />
      ))}
    </div>
  );
}
