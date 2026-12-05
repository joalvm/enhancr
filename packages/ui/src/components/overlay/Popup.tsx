import type { KeyboardEvent, PropsWithChildren, RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { CHOOSABLE } from '../../lib/popup-nav';

/** Where focus goes when a list opens: the chosen entry, or an end of the list. */
export type PopupEnter = 'first' | 'last' | 'selected';

type PopupProps = PropsWithChildren<{
  /** Whether the list is showing. */
  open: boolean;
  /** The entry that takes focus when the list opens. */
  enter: PopupEnter;
}>;

function entryToFocus(popup: HTMLDivElement, enter: PopupEnter): HTMLElement | undefined {
  if (enter === 'selected') {
    const chosen = popup.querySelector<HTMLElement>('[aria-selected="true"]:not(:disabled)');

    if (chosen !== null) {
      return chosen;
    }
  }

  const entries = popup.querySelectorAll<HTMLElement>(CHOOSABLE);

  return enter === 'last' ? entries[entries.length - 1] : entries[0];
}

/**
 * Top-layer anchored floating list. CSS anchors it to its trigger and flips it near edges.
 */
export function Popup({ open, enter, children }: PopupProps) {
  const popup = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = popup.current;

    if (!open || element === null) {
      return undefined;
    }

    element.showPopover();
    entryToFocus(element, enter)?.focus();

    return () => {
      if (element.matches(':popover-open')) {
        element.hidePopover();
      }
    };
  }, [open, enter]);

  return (
    <div ref={popup} popover="manual" data-part="popup" className="popup">
      {children}
    </div>
  );
}

/** Contract for a list inside a popup: accessible name, element ref, and keyboard handler. */
export type PopupListProps = PropsWithChildren<{
  label: string;
  ref: RefObject<HTMLDivElement | null>;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}>;
