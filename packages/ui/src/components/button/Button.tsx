import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap',
    'transition-colors duration-100',
    'disabled:pointer-events-none',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-accent-solid font-heading text-accent-foreground hover:bg-accent-solid-hover disabled:bg-hairline disabled:text-disabled',
        // The label identifies a text button; the fill and a quiet edge only lift it off the panel.
        secondary:
          'border border-hairline-strong bg-surface-raised font-emphasis text-primary hover:bg-surface-hover disabled:border-hairline disabled:bg-surface disabled:text-disabled',
        ghost: 'text-secondary hover:bg-surface-hover hover:text-primary disabled:opacity-40',
        danger:
          'bg-danger-soft font-heading text-danger hover:bg-surface-hover disabled:opacity-40',
      },
      size: {
        sm: 'h-control-sm rounded-sm px-2.5 text-xs',
        md: 'h-control rounded-sm px-2.5 text-xs',
        lg: 'h-control-lg rounded-btn px-4 text-sm',
      },
      width: {
        auto: '',
        fill: 'w-full',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'sm',
      width: 'auto',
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

/** A text button; an icon or key cap next to the label goes inside `children`. */
export function Button({ variant, size, width, onClick, disabled, title, children }: ButtonProps) {
  return (
    <button
      type="button"
      data-part="button"
      data-variant={variant ?? 'secondary'}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(buttonVariants({ variant, size, width }))}
    >
      {children}
    </button>
  );
}
