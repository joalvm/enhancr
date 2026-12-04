import type { PropsWithChildren } from 'react';
import { BackendStatus } from './BackendStatus';
import { Brand } from './Brand';
import { ToolbarActions } from './ToolbarActions';
import { WindowControls } from './WindowControls';

/**
 * The app's one toolbar, in the title bar: what is open, what the queue is
 * doing, how the machine stands, and the two doors that are not about this
 * video. Whatever the middle leaves empty is what the window is dragged by.
 */
export function TitleBar({ children }: PropsWithChildren) {
  return (
    <header
      data-part="titlebar"
      className="titlebar hairline-b flex h-titlebar shrink-0 items-center gap-3 bg-canvas pl-3.5"
    >
      <Brand />
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-divider" />
      <div
        data-part="titlebar-drag"
        className="flex min-w-0 flex-1 items-center justify-between gap-3"
      >
        {children}
      </div>
      <BackendStatus />
      <ToolbarActions />
      <WindowControls />
    </header>
  );
}
