import type { PropsWithChildren } from 'react';
import { cn } from './cn';

type CaptionButtonProps = {
  /** What the control does — the only name it has. */
  label: string;
  onClick: () => void;
  /** `close` is the one every desktop paints red under the pointer. */
  tone?: 'normal' | 'close';
};

const BASE =
  'flex h-full w-10 shrink-0 items-center justify-center text-muted transition-colors duration-100 hover:bg-surface-hover hover:text-primary';

/** A window caption button: full height of the title bar, as wide as the system's own. The glyph is its content. */
export function CaptionButton({
  label,
  onClick,
  tone = 'normal',
  children,
}: PropsWithChildren<CaptionButtonProps>) {
  return (
    <button
      type="button"
      data-part="caption-button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(BASE, tone === 'close' && 'hover:bg-danger hover:text-accent-foreground')}
    >
      {children}
    </button>
  );
}
