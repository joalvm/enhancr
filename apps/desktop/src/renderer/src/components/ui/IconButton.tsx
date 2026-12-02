import type { PropsWithChildren } from 'react';
import { cn } from './cn';

type IconButtonProps = {
  /** What the control does — the only name it has. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
};

const BASE =
  'inline-flex h-control-sm w-control-sm shrink-0 items-center justify-center rounded-sm text-muted transition-colors duration-100 hover:bg-surface-hover hover:text-primary disabled:pointer-events-none disabled:opacity-30';

/** A button whose only content is a glyph, named for assistive technology. */
export function IconButton({
  label,
  onClick,
  disabled,
  active = false,
  children,
}: PropsWithChildren<IconButtonProps>) {
  return (
    <button
      type="button"
      data-part="icon-button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(BASE, active && 'bg-surface-active text-accent')}
    >
      {children}
    </button>
  );
}
