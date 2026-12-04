import { ChevronRight } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

type LinkButtonProps = PropsWithChildren<{
  onClick: () => void;
  /** Set when it shows or hides something; the chevron then turns while it is open. */
  expanded?: boolean;
}>;

/** A quiet text action with a chevron after it — `Formato y códec ›`. */
export function LinkButton({ expanded, onClick, children }: LinkButtonProps) {
  return (
    <button
      type="button"
      data-part="link-button"
      aria-expanded={expanded}
      onClick={onClick}
      className="flex h-6 shrink-0 items-center gap-0.5 rounded-xs text-xs text-secondary transition-colors duration-100 hover:text-primary"
    >
      {children}
      <ChevronRight
        aria-hidden="true"
        size={12}
        strokeWidth={2}
        className={cn('transition-transform duration-100', expanded === true && 'rotate-90')}
      />
    </button>
  );
}
