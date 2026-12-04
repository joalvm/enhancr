import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { selectStepCount } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { PresetSelect } from './PresetSelect';

/** The panel's name, how many steps the chain has, and the preset it came from. */
export function InspectorHeader() {
  const { t } = useMessages('workspace');
  const count = useStore(workspaceStore, selectStepCount);

  return (
    <header
      data-part="inspector-header"
      className="flex h-panelhead shrink-0 items-center gap-2 px-3.5 hairline-b"
    >
      <h2 className="shrink-0 text-md font-heading whitespace-nowrap text-primary">
        {t('chain.title')}
      </h2>
      {count === 0 ? null : (
        <>
          <span className="shrink-0 text-xs whitespace-nowrap text-muted">
            {t('chain.count', { count })}
          </span>
          <span className="flex-1" />
          <PresetSelect />
        </>
      )}
    </header>
  );
}
