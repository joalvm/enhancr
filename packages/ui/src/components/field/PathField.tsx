import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

type PathFieldProps = PropsWithChildren<{
  label: string;
  /** A path on this machine, or null when there is none. */
  value: string | null;
  /** What stands in for a path there is not. */
  empty: string;
}>;

/** A folder or file the app resolved: its name, the path under it, and what can be done with it on the right. */
export function PathField({ label, value, empty, children }: PathFieldProps) {
  return (
    <div data-part="path-field" className="flex min-w-0 flex-col gap-1">
      <div className="flex min-h-control items-center justify-between gap-3">
        <span className="truncate text-sm text-primary">{label}</span>
        <div className="flex shrink-0 items-center gap-1.5">{children}</div>
      </div>
      <div
        title={value ?? undefined}
        className={cn(
          'truncate text-xs select-text',
          value === null ? 'text-danger' : 'text-muted',
        )}
      >
        {value ?? empty}
      </div>
    </div>
  );
}
