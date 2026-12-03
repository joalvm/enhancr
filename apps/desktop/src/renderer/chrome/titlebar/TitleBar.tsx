import type { PropsWithChildren } from 'react';
import { BackendStatus } from './BackendStatus';
import { Brand } from './Brand';
import { ToolbarActions } from './ToolbarActions';
import { WindowControls } from './WindowControls';

/**
 * The app's one toolbar, in the title bar: what video is open, how the machine
 * stands, and the two doors that are not about this video. The empty middle
 * is what the window is dragged by.
 */
export function TitleBar({ children }: PropsWithChildren) {
  return (
    <header
      data-part="titlebar"
      className="titlebar hairline-b flex h-titlebar shrink-0 items-center gap-3 bg-surface pr-0 pl-3"
    >
      <Brand />
      <div data-part="titlebar-drag" className="min-w-0 flex-1">
        {children}
      </div>
      <BackendStatus />
      <ToolbarActions />
      <WindowControls />
    </header>
  );
}
