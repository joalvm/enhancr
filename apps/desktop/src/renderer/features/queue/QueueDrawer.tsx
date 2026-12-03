import { QueueTable } from './QueueTable';

/** The whole queue over the lower part of the viewer; the video stays on screen above it. */
export function QueueDrawer() {
  return (
    <div data-part="queue-drawer" className="hairline-t flex h-72 shrink-0 flex-col bg-surface">
      <QueueTable />
    </div>
  );
}
