import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const fieldVariants = cva('flex min-w-0', {
  variants: {
    layout: {
      stack: 'flex-col gap-1.5',
      inline: 'items-center justify-between gap-2.5',
    },
  },
  defaultVariants: {
    layout: 'stack',
  },
});

type FieldProps = VariantProps<typeof fieldVariants> & {
  label: string;
  /** The sentence under the control that says what the setting is for. */
  hint?: string;
};

/** One setting: what it is, the control, and what it is for — stacked, or on one line. */
export function Field({ label, hint, layout, children }: PropsWithChildren<FieldProps>) {
  return (
    <div data-part="field" className="flex min-w-0 flex-col gap-1.5">
      <div className={cn(fieldVariants({ layout }))}>
        <span className="text-xs text-secondary">{label}</span>
        {children}
      </div>
      {hint === undefined ? null : (
        <span className="text-xs leading-normal text-muted">{hint}</span>
      )}
    </div>
  );
}
