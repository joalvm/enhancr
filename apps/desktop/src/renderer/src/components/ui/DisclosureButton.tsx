import { ChevronDown } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { cn } from './cn';

/** How a disclosure reads: as the name of the thing it opens, or as a quiet way into more. */
type Look = 'title' | 'quiet';

type DisclosureButtonProps = PropsWithChildren<{
  /** Whether what it opens is showing. */
  expanded: boolean;
  onClick: () => void;
  look?: Look;
}>;

const BASE =
  'flex h-control-sm w-full min-w-0 items-center gap-1.5 rounded-sm px-1.5 text-left transition-colors duration-100 hover:bg-surface-hover';

const LOOK: Record<Look, string> = {
  title: 'text-sm font-emphasis text-primary',
  quiet: 'text-xs font-emphasis text-secondary hover:text-primary',
};

/** Opens or closes what is under it; the chevron always shows which way. */
export function DisclosureButton({
  expanded,
  onClick,
  look = 'title',
  children,
}: DisclosureButtonProps) {
  return (
    <button
      type="button"
      data-part="disclosure"
      aria-expanded={expanded}
      onClick={onClick}
      className={cn(BASE, LOOK[look])}
    >
      <ChevronDown
        aria-hidden="true"
        size={12}
        strokeWidth={1.5}
        className={cn(
          'shrink-0 text-muted transition-transform duration-100',
          expanded && 'rotate-180',
        )}
      />
      {children}
    </button>
  );
}
