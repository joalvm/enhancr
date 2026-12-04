import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';

const LOOK = {
  // Figures — `480p → 960p`, `2×` — set in mono so digits line up.
  figure: 'font-mono tabular-nums',
  // A word or two — `Clean`, `Real video`.
  word: 'font-body',
} as const;

type ChipProps = PropsWithChildren<{
  /** Whether it holds figures or words. */
  look?: keyof typeof LOOK;
}>;

/** A short fact — what a step changes, `480p → 960p`, or what a preset does, `Clean`. */
export function Chip({ look = 'figure', children }: ChipProps) {
  return (
    <span
      data-part="chip"
      className={cn(
        'shrink-0 rounded-xs bg-surface-hover px-1.5 py-0.5 text-2xs whitespace-nowrap text-secondary',
        LOOK[look],
      )}
    >
      {children}
    </span>
  );
}
