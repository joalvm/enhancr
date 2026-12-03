import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const dotVariants = cva('size-1.5 shrink-0 rounded-full', {
  variants: {
    tone: {
      success: 'bg-success',
      warning: 'bg-warning',
      danger: 'bg-danger',
      muted: 'bg-muted',
      faint: 'bg-faint',
    },
    waiting: {
      true: 'animate-pulse motion-reduce:animate-none',
      false: '',
    },
  },
  defaultVariants: {
    waiting: false,
  },
});

type StatusDotProps = {
  tone: 'success' | 'warning' | 'danger' | 'muted' | 'faint';
  /** A dot that is waiting for an answer breathes; one that has it stands still. */
  waiting?: boolean;
};

/** The smallest possible status: one point, colored by what it stands for. */
export function StatusDot({ tone, waiting = false }: StatusDotProps) {
  return (
    <span
      data-part="status-dot"
      data-tone={tone}
      aria-hidden="true"
      className={cn(dotVariants({ tone, waiting }))}
    />
  );
}
