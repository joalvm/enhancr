import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const captionButtonVariants = cva(
  'flex h-full w-10 shrink-0 items-center justify-center text-muted transition-colors duration-100 hover:bg-surface-hover hover:text-primary',
  {
    variants: {
      tone: {
        normal: '',
        close: 'hover:bg-danger hover:text-accent-foreground',
      },
    },
    defaultVariants: {
      tone: 'normal',
    },
  },
);

type CaptionButtonProps = PropsWithChildren<
  VariantProps<typeof captionButtonVariants> & {
    /** What the control does — the only name it has. */
    label: string;
    onClick: () => void;
  }
>;

/** A window caption button: full height of the title bar, as wide as the system's own. */
export function CaptionButton({ label, onClick, tone, children }: CaptionButtonProps) {
  return (
    <button
      type="button"
      data-part="caption-button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(captionButtonVariants({ tone }))}
    >
      {children}
    </button>
  );
}
