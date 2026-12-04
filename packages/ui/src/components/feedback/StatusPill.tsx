import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const pillVariants = cva(
  'shrink-0 rounded-full px-2 py-0.5 text-2xs font-heading whitespace-nowrap',
  {
    variants: {
      tone: {
        running: 'bg-accent-soft text-accent-strong',
        preparing: 'bg-warning-soft text-warning',
        waiting: 'bg-surface-hover text-secondary',
        done: 'bg-success-soft text-success',
        error: 'bg-danger-soft text-danger',
      },
    },
  },
);

type StatusPillProps = PropsWithChildren<VariantProps<typeof pillVariants>>;

/** Where a job stands, in one word and one color. */
export function StatusPill({ tone, children }: StatusPillProps) {
  return (
    <span data-part="status-pill" data-tone={tone} className={cn(pillVariants({ tone }))}>
      {children}
    </span>
  );
}
