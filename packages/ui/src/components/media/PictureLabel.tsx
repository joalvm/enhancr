import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const labelVariants = cva(
  'pointer-events-none absolute top-3 rounded-sm bg-label px-2 py-0.75 text-2xs font-emphasis text-label-foreground',
  {
    variants: {
      side: {
        start: 'left-3',
        end: 'right-3',
      },
    },
  },
);

/** What one side of the picture is, written on the picture. */
export function PictureLabel({
  side,
  children,
}: PropsWithChildren<VariantProps<typeof labelVariants>>) {
  return (
    <span data-part="picture-label" className={cn(labelVariants({ side }))}>
      {children}
    </span>
  );
}
