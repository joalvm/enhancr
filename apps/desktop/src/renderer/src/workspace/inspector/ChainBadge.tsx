import type { PropsWithChildren } from 'react';

/** A node's place on the chain's spine: an enhancement's number, or a mark for where the video enters or leaves. */
export function ChainBadge({ children }: PropsWithChildren) {
  return (
    <span
      data-part="chain-badge"
      className="absolute top-0.5 left-0 z-10 flex size-5.5 items-center justify-center rounded-full border border-hairline-strong bg-surface text-2xs font-emphasis text-secondary tabular-nums"
    >
      {children}
    </span>
  );
}
