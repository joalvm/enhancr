import type { ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

type ButtonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  children: ReactNode;
};

const variantClass: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-foreground hover:bg-accent-hover',
  secondary: 'bg-surface-raised text-primary border border-hairline-strong hover:bg-surface-hover',
  ghost: 'text-secondary hover:text-primary hover:bg-surface-hover',
  danger: 'text-danger border border-transparent hover:border-danger/30 hover:bg-danger/10',
};

const sizeClass: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-[30px] px-3 text-sm gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  onClick,
  disabled,
  ariaLabel,
  children,
}: ButtonProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-md font-[510] transition-colors duration-100 disabled:pointer-events-none disabled:opacity-40 ${variantClass[variant]} ${sizeClass[size]}`}
    >
      {children}
    </button>
  );
}
