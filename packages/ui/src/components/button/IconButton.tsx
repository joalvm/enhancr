import { cva } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const iconButtonVariants = cva(
  'inline-flex h-control-sm w-control-sm shrink-0 items-center justify-center rounded-sm text-muted transition-colors duration-100 hover:bg-surface-hover hover:text-primary disabled:pointer-events-none disabled:opacity-30',
  {
    variants: {
      active: {
        true: 'bg-surface-active text-accent',
        false: '',
      },
    },
    defaultVariants: {
      active: false,
    },
  },
);

type IconButtonProps = PropsWithChildren<{
  /** What the control does — the only name it has. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}>;

/** A button whose only content is a glyph, named for assistive technology. */
export function IconButton({
  label,
  onClick,
  disabled,
  active = false,
  children,
}: IconButtonProps) {
  return (
    <button
      type="button"
      data-part="icon-button"
      data-active={active}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(iconButtonVariants({ active }))}
    >
      {children}
    </button>
  );
}
