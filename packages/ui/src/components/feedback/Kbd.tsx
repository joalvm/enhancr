import type { PropsWithChildren } from 'react';

/** A key or a chord, as it is printed on the keyboard. */
export function Kbd({ children }: PropsWithChildren) {
  return (
    <kbd
      data-part="kbd"
      className="rounded-xs border border-hairline-selected px-1 font-mono text-3xs leading-4 font-body text-muted"
    >
      {children}
    </kbd>
  );
}
