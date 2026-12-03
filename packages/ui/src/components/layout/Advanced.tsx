import type { PropsWithChildren } from 'react';
import { useState } from 'react';
import { DisclosureButton } from '../button/DisclosureButton';

type AdvancedProps = PropsWithChildren<{
  label: string;
}>;

/**
 * The settings an everyday user has no need for, folded away under one word.
 * They open when asked for and stay open for as long as their step is on screen.
 */
export function Advanced({ label, children }: AdvancedProps) {
  const [open, setOpen] = useState(false);

  return (
    <div data-part="advanced" data-open={open} className="hairline-t mt-2 pt-1">
      <DisclosureButton look="quiet" expanded={open} onClick={() => setOpen(!open)}>
        {label}
      </DisclosureButton>
      {open ? <div className="flex flex-col gap-3 pt-2">{children}</div> : null}
    </div>
  );
}
