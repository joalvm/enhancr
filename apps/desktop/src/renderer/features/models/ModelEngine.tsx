import type { ModelInfo } from '@contracts';
import { useMessages } from '@i18n';
import { Button, cn } from '@ui';
import type { EngineBuild } from '../../shell/models-store';
import { buildView } from './lib';

type ModelEngineProps = {
  model: ModelInfo;
  build: EngineBuild | undefined;
  onCompile: () => void;
};

/** The engine's state when there is one to name; the way to compile it when there is something to do. */
export function ModelEngine({ model, build, onCompile }: ModelEngineProps) {
  const { t, i18n } = useMessages('models');
  const view = buildView(model, build, i18n);

  return (
    <div data-part="model-engine" className="flex shrink-0 items-center gap-2">
      {view.label === null ? null : (
        <span
          title={view.reason ?? undefined}
          className={cn('max-w-48 truncate text-xs', view.text)}
        >
          {view.label}
        </span>
      )}
      {view.canCompile ? (
        <Button onClick={onCompile} disabled={build?.state === 'building'}>
          {t('build')}
        </Button>
      ) : null}
    </div>
  );
}
