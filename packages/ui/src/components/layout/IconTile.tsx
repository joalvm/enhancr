import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const tileVariants = cva(
  'flex shrink-0 items-center justify-center bg-surface-hover text-secondary',
  {
    variants: {
      size: {
        sm: 'size-7 rounded-sm',
        md: 'size-8 rounded-btn',
        lg: 'size-14 rounded-lg',
      },
    },
    defaultVariants: {
      size: 'sm',
    },
  },
);

/** The square a glyph sits in, to tell kinds of things apart at a glance. */
export function IconTile({ size, children }: PropsWithChildren<VariantProps<typeof tileVariants>>) {
  return (
    <span data-part="icon-tile" aria-hidden="true" className={cn(tileVariants({ size }))}>
      {children}
    </span>
  );
}
