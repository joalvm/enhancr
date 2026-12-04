import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const buttonVariants = cva(
  'inline-flex h-control shrink-0 items-center justify-center gap-1.5 rounded-sm px-3 text-xs font-emphasis transition-colors duration-100 disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover',
        // The label identifies a text button; the fill and a quiet edge only lift it off the panel.
        secondary:
          'border border-hairline-strong bg-surface-raised text-primary hover:bg-surface-hover',
        ghost: 'h-control-sm text-secondary hover:bg-surface-hover hover:text-primary',
        danger: 'text-danger hover:bg-surface-hover',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

type ButtonProps = PropsWithChildren<
  VariantProps<typeof buttonVariants> & {
    onClick?: () => void;
    disabled?: boolean;
    /** The tooltip, and what a screen reader says when the label is not enough. */
    title?: string;
  }
>;

/** A text button; an icon next to the label goes inside `children`. */
export function Button({ variant, onClick, disabled, title, children }: ButtonProps) {
  return (
    <button
      type="button"
      data-part="button"
      data-variant={variant ?? 'secondary'}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(buttonVariants({ variant }))}
    >
      {children}
    </button>
  );
}
