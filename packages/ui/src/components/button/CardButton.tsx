import { cva, type VariantProps } from 'class-variance-authority';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const cardVariants = cva(
  [
    'flex min-w-0 text-left',
    'transition-colors duration-100',
    'disabled:pointer-events-none disabled:opacity-40',
  ],
  {
    variants: {
      look: {
        // A choice that stands on its own: a lifted card the whole of which is pressed.
        tile: 'w-full items-start gap-3 rounded-md bg-surface-raised p-3 hover:bg-surface-hover',
        // The pressable part of a card that holds other controls beside it.
        plain: 'flex-1 items-center gap-2.5 self-stretch rounded-sm',
      },
    },
    defaultVariants: {
      look: 'tile',
    },
  },
);

type CardButtonProps = PropsWithChildren<
  VariantProps<typeof cardVariants> & {
    onClick: () => void;
    /** Set when the press shows or hides what the card holds. */
    expanded?: boolean;
    disabled?: boolean;
    title?: string;
  }
>;

/** A card, or the part of one, that is pressed as a whole; what it shows goes inside. */
export function CardButton({
  look,
  expanded,
  disabled,
  title,
  onClick,
  children,
}: CardButtonProps) {
  return (
    <button
      type="button"
      data-part="card-button"
      aria-expanded={expanded}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(cardVariants({ look }))}
    >
      {children}
    </button>
  );
}
