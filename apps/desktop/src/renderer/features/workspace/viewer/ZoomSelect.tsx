import { useMessages } from '@i18n';
import { type PictureZoom, Select } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { selectZoom } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

const ZOOMS: readonly PictureZoom[] = ['fit', '1', '2'];

/** How big the picture is drawn: fitted, or at its own pixels to judge detail. */
export function ZoomSelect() {
  const { t } = useMessages('workspace');
  const zoom = useStore(workspaceStore, selectZoom);
  const options = useMemo(
    () =>
      ZOOMS.map((value) => ({
        value,
        label: t(value === 'fit' ? 'viewer.zoomFit' : `viewer.zoom${value}`),
      })),
    [t],
  );

  return (
    <Select
      look="ghost"
      label={t('viewer.zoom')}
      options={options}
      value={zoom}
      onChange={(value) => {
        const picked = ZOOMS.find((candidate) => candidate === value);

        if (picked !== undefined) {
          workspaceStore.getState().setZoom(picked);
        }
      }}
    />
  );
}
