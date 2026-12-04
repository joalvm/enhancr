import { useMessages } from '@i18n';
import { Compare, CompareOriginal, Picture, Video } from '@ui';
import { useStore } from 'zustand';
import { mediaUrl } from '../../../media/format';
import { usePlayer } from '../hooks/use-player';
import { usePreviewLoop } from '../hooks/use-preview-loop';
import type { ViewMode } from '../workspace.slice';
import {
  selectFps,
  selectPreview,
  selectProbe,
  selectSource,
  selectSplit,
  selectView,
  selectZoom,
} from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ResultLayer } from './ResultLayer';
import { StageLabels } from './StageLabels';

const SHOW_ORIGINAL = { original: 'all', compare: 'cut', result: 'none' } as const satisfies Record<
  ViewMode,
  'all' | 'cut' | 'none'
>;

/**
 * The picture on black. The original always plays — it keeps the clock — and
 * the preview sits under it, shown beside the cut or alone.
 */
export function ViewerStage() {
  const { t } = useMessages('workspace');
  const player = usePlayer();
  const source = useStore(workspaceStore, selectSource);
  const probe = useStore(workspaceStore, selectProbe);
  const fps = useStore(workspaceStore, selectFps);
  const preview = useStore(workspaceStore, selectPreview);
  const view = useStore(workspaceStore, selectView);
  const split = useStore(workspaceStore, selectSplit);
  const zoom = useStore(workspaceStore, selectZoom);
  const ratio = probe === null || probe.height <= 0 ? null : probe.width / probe.height;
  const file = view === 'original' ? null : (preview?.file ?? null);

  usePreviewLoop(player);

  return (
    <div data-part="viewer-stage" className="flex min-h-0 min-w-0 flex-1 bg-stage p-6">
      <Picture ratio={ratio} width={probe?.width ?? null} zoom={zoom}>
        <Compare
          split={split}
          cutting={view === 'compare'}
          label={t('viewer.split')}
          onSplit={(next) => workspaceStore.getState().setSplit(next)}
        >
          {file === null || preview === null || fps === null ? null : (
            <ResultLayer file={file} offset={preview.range.start / fps} />
          )}
          <CompareOriginal show={SHOW_ORIGINAL[view]}>
            {/* Another video is another element: it starts from its first frame with nothing left over. */}
            <Video
              key={source ?? ''}
              src={source === null ? null : mediaUrl(source)}
              attach={player.attach}
            />
          </CompareOriginal>
        </Compare>
        <StageLabels />
      </Picture>
    </div>
  );
}
