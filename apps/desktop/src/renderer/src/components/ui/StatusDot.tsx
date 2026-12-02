import { cn } from '../../components/ui/cn';

export type StatusTone = 'success' | 'warning' | 'danger' | 'muted' | 'faint';

type StatusDotProps = {
  tone: StatusTone;
  /** A dot that is waiting for an answer breathes; one that has it stands still. */
  waiting?: boolean;
};

const FILL: Record<StatusTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  muted: 'bg-muted',
  faint: 'bg-faint',
};

/** The smallest possible status: one point, colored by what it stands for. */
export function StatusDot({ tone, waiting = false }: StatusDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        FILL[tone],
        waiting && 'animate-pulse motion-reduce:animate-none',
      )}
    />
  );
}
