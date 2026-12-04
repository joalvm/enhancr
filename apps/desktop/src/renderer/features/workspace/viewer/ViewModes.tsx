import { useMessages } from '@i18n';
import { SegmentedControl } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import type { ViewMode } from '../workspace.slice';
import { selectPreview, selectView } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const MODES: readonly ViewMode[] = ['original', 'compare', 'result'];

/** The video as it is, cut against the preview, or the preview alone — the last two once there is one. */
export function ViewModes() {
  const { t } = useMessages('workspace');
  const view = useStore(workspaceStore, selectView);
  const ready = useStore(workspaceStore, selectPreview)?.status === 'ready';
  const options = useMemo(
    () =>
      MODES.map((mode) => ({
        value: mode,
        label: t(`viewer.${mode}`),
        disabled: mode !== 'original' && !ready,
        ...(mode !== 'original' && !ready ? { hint: t('viewer.needsPreview') } : {}),
      })),
    [ready, t],
  );

  return (
    <SegmentedControl
      surface="toolbar"
      label={t('viewer.modes')}
      options={options}
      value={view}
      onChange={(mode) => workspaceStore.getState().setView(mode)}
    />
  );
}
