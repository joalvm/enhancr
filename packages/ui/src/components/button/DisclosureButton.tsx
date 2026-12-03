import { cva, type VariantProps } from 'class-variance-authority';
import { ChevronDown } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const disclosureVariants = cva(
  'flex h-control-sm w-full min-w-0 items-center gap-1.5 rounded-sm px-1.5 text-left transition-colors duration-100 hover:bg-surface-hover',
  {
    variants: {
      look: {
        title: 'text-sm font-emphasis text-primary',
        quiet: 'text-xs font-emphasis text-secondary hover:text-primary',
      },
    },
    defaultVariants: {
      look: 'title',
    },
  },
);

type DisclosureButtonProps = PropsWithChildren<
  VariantProps<typeof disclosureVariants> & {
    /** Whether what it opens is showing. */
    expanded: boolean;
    onClick: () => void;
  }
>;

/** Opens or closes what is under it; the chevron always shows which way. */
export function DisclosureButton({ expanded, onClick, look, children }: DisclosureButtonProps) {
  return (
    <button
      type="button"
      data-part="disclosure"
      data-expanded={expanded}
      aria-expanded={expanded}
      onClick={onClick}
      className={cn(disclosureVariants({ look }))}
    >
      <ChevronDown
        aria-hidden="true"
        size={12}
        strokeWidth={1.5}
        className={cn(
          'shrink-0 text-muted transition-transform duration-100',
          expanded && 'rotate-180',
        )}
      />
      {children}
    </button>
  );
}
