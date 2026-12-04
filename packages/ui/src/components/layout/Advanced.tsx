import { ChevronRight } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { cn } from '../../lib/cn';

type AdvancedProps = PropsWithChildren<{
  label: string;
  /** What is set in there right now, said on the right while it is folded. */
  summary?: string;
}>;

/**
 * The settings an everyday user has no need for, folded away under one word.
 * They open when asked for and stay open for as long as their step is on screen.
 */
export function Advanced({ label, summary, children }: AdvancedProps) {
  const [open, setOpen] = useState(false);

  return (
    <div data-part="advanced" data-open={open} className="flex flex-col gap-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-7 w-full min-w-0 items-center justify-between gap-2 rounded-xs text-left text-xs text-secondary hover:text-primary"
      >
        <span className="flex items-center gap-0.5">
          {label}
          <ChevronRight
            aria-hidden="true"
            size={12}
            strokeWidth={2}
            className={cn('transition-transform duration-100', open && 'rotate-90')}
          />
        </span>
        {summary === undefined || open ? null : (
          <span className="truncate text-muted">{summary}</span>
        )}
      </button>
      {open ? <div className="flex flex-col gap-3">{children}</div> : null}
    </div>
  );
}
