import { PreviewButton } from './PreviewButton';
import { PreviewStatus } from './PreviewStatus';
import { ViewModes } from './ViewModes';
import { ZoomSelect } from './ZoomSelect';

/** Over the picture: what is shown and how big, and the preview that gives something to compare. */
export function ViewerToolbar() {
  return (
    <div
      data-part="viewer-toolbar"
      className="hairline-b flex min-h-toolbar shrink-0 flex-wrap items-center gap-2 bg-toolbar px-3 py-1.5"
    >
      <ViewModes />
      <ZoomSelect />
      <span aria-hidden="true" className="flex-1" />
      <PreviewStatus />
      <PreviewButton />
    </div>
  );
}
