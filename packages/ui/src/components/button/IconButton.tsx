import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const iconButtonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center',
    'transition-colors duration-100',
    'disabled:pointer-events-none disabled:opacity-30',
  ],
  {
    variants: {
      look: {
        ghost:
          'size-control-sm rounded-sm text-secondary hover:bg-surface-hover hover:text-primary',
        transport: 'size-7.5 rounded-sm text-secondary hover:bg-surface-hover hover:text-primary',
        play: 'size-8.5 rounded-full bg-handle text-handle-foreground hover:opacity-90',
      },
      active: {
        true: 'bg-surface-active text-primary',
        false: '',
      },
    },
    defaultVariants: {
      look: 'ghost',
      active: false,
    },
  },
);

type IconButtonProps = PropsWithChildren<
  VariantProps<typeof iconButtonVariants> & {
    /** What the control does — the only name it has. */
    label: string;
    onClick: () => void;
    disabled?: boolean;
  }
>;

/** A button whose only content is a glyph, named for assistive technology. */
export function IconButton({ label, onClick, disabled, look, active, children }: IconButtonProps) {
  return (
    <button
      type="button"
      data-part="icon-button"
      data-active={active ?? false}
      aria-label={label}
      aria-pressed={active ?? undefined}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(iconButtonVariants({ look, active }))}
    >
      {children}
    </button>
  );
}
