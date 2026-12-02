import type { PropsWithChildren } from 'react';
import { cn } from './cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type ButtonProps = {
  variant?: ButtonVariant;
  onClick?: () => void;
  disabled?: boolean;
  /** The tooltip, and what a screen reader says when the label is not enough. */
  title?: string;
};

const BASE =
  'inline-flex h-control shrink-0 items-center justify-center gap-1.5 rounded-sm px-3 text-xs font-emphasis transition-colors duration-100 disabled:pointer-events-none disabled:opacity-40';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent-solid text-accent-foreground hover:bg-accent-solid-hover',
  secondary: 'border border-control bg-surface-raised text-primary hover:bg-surface-hover',
  ghost: 'h-control-sm text-secondary hover:bg-surface-hover hover:text-primary',
  danger: 'text-danger hover:bg-danger/10',
};

/** A text button; an icon next to the label goes inside `children`. */
export function Button({
  variant = 'secondary',
  onClick,
  disabled,
  title,
  children,
}: PropsWithChildren<ButtonProps>) {
  return (
    <button
      type="button"
      data-part="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(BASE, VARIANT[variant])}
    >
      {children}
    </button>
  );
}
