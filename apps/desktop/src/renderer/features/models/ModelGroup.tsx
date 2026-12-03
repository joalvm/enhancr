import type { ModelCategory } from '@contracts';
import { useMessages } from '@i18n';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../shell/models-store';
import { ModelRow } from './ModelRow';

type ModelGroupProps = {
  category: ModelCategory;
};

/** The models of one kind under a heading. */
export function ModelGroup({ category }: ModelGroupProps) {
  const { t } = useMessages('models');
  const catalog = useStore(modelsStore, selectCatalog);
  const models = useMemo(
    () => (catalog ?? []).filter((model) => model.category === category),
    [catalog, category],
  );

  return (
    <section data-part="model-group" className="mb-4">
      <h3 className="mb-1 text-xs font-emphasis text-secondary">{t(`categories.${category}`)}</h3>
      {models.length === 0 ? (
        <p className="py-2 text-sm text-muted">{t('none')}</p>
      ) : (
        models.map((model) => <ModelRow key={model.id} id={model.id} />)
      )}
    </section>
  );
}
