import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const originalVariants = cva('absolute inset-0', {
  variants: {
    show: {
      // Left of the cut only.
      cut: 'compare-original',
      all: '',
      // Still playing, so the result can follow its clock, but out of sight.
      none: 'invisible',
    },
  },
  defaultVariants: {
    show: 'cut',
  },
});

/** The picture shown left of the cut of the `Compare` it sits in, or all of it, or none. */
export function CompareOriginal({
  show,
  children,
}: PropsWithChildren<VariantProps<typeof originalVariants>>) {
  return (
    <div data-part="compare-original" className={cn(originalVariants({ show }))}>
      {children}
    </div>
  );
}
