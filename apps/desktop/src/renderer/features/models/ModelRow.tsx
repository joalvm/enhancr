import { useMessages } from '@i18n';
import { StatusDot } from '@ui';
import { memo } from 'react';
import { useStore } from 'zustand';
import { modelName } from '../../shell/model-label';
import { modelsStore, selectBuild, selectBuildFor, selectModelFor } from '../../shell/models-store';
import { modelMeta, readiness } from './lib';
import { ModelEngine } from './ModelEngine';

type ModelRowProps = {
  id: string;
};

/** One model: what it is for, and beside it whether it is optimized for this graphics card. */
export const ModelRow = memo(function ModelRow({ id }: ModelRowProps) {
  const { i18n, locale } = useMessages('models');
  const model = useStore(modelsStore, selectModelFor(id));
  const build = useStore(modelsStore, selectBuildFor(id));
  const compile = useStore(modelsStore, selectBuild);

  if (model === undefined) {
    return null;
  }

  return (
    <div
      data-part="model-row"
      className="flex min-h-11 items-center gap-3 border-b border-hairline last:border-b-0"
    >
      <StatusDot tone={readiness(model)} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-primary">{modelName(model, i18n)}</p>
        <p title={model.description} className="truncate text-xs text-muted">
          {modelMeta(model, i18n, locale)}
        </p>
      </div>
      <ModelEngine model={model} build={build} onCompile={() => void compile(id)} />
    </div>
  );
});
