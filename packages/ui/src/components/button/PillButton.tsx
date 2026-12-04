import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

type PillButtonProps = PropsWithChildren<{
  /** What it opens is on screen right now. */
  on: boolean;
  title: string;
  onClick: () => void;
}>;

/** A rounded status that opens what it reports on — the queue's progress in the title bar. */
export function PillButton({ on, title, onClick, children }: PillButtonProps) {
  return (
    <button
      type="button"
      data-part="pill-button"
      aria-pressed={on}
      title={title}
      onClick={onClick}
      className={cn(
        'flex h-control-sm shrink-0 items-center gap-2 rounded-full px-3',
        'transition-colors duration-100',
        'text-xs text-secondary',
        on ? 'bg-surface-active' : 'bg-surface-raised hover:bg-surface-hover',
      )}
    >
      {children}
    </button>
  );
}
