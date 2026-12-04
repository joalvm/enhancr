import { cn } from '../../lib/cn';

type CountBadgeProps = {
  count: number;
};

/** How many of something, as a small round figure beside its name. */
export function CountBadge({ count }: CountBadgeProps) {
  return (
    <span
      data-part="count-badge"
      className={cn(
        'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.5 text-2xs tabular-nums',
        count === 0 ? 'bg-surface-hover text-secondary' : 'bg-surface-active text-primary',
      )}
    >
      {count}
    </span>
  );
}
