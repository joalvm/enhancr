import type { KeyboardEvent, PropsWithChildren, RefObject } from 'react';
import { useEffect, useRef } from 'react';

/** Where focus goes when a list opens: the chosen entry, or an end of the list. */
export type PopupEnter = 'first' | 'last' | 'selected';

type PopupProps = PropsWithChildren<{
  /** Whether the list is showing. */
  open: boolean;
  /** The entry that takes focus when the list opens. */
  enter: PopupEnter;
}>;

/** The entry focus goes to when the list opens: the chosen one, or an end of the list. */
function entryToFocus(popup: HTMLDivElement, enter: PopupEnter): HTMLElement | undefined {
  if (enter === 'selected') {
    const chosen = popup.querySelector<HTMLElement>('[aria-selected="true"]');

    if (chosen !== null) {
      return chosen;
    }
  }

  const entries = popup.querySelectorAll<HTMLElement>('[data-option]');

  return enter === 'last' ? entries[entries.length - 1] : entries[0];
}

/**
 * A list floating over everything, hung from the button that opened it. The
 * browser keeps it in its top layer — nothing scrolls over or clips it — and
 * the stylesheet anchors it to its button, so it follows the button and turns
 * over by itself near the window's edge. It is in the page from the start and
 * only shown while `open`; the keys pressed in it are answered by the list it
 * carries.
 */
export function Popup({ open, enter, children }: PopupProps) {
  const popup = useRef<HTMLDivElement>(null);

  // Owns the list's time on screen: shown when it opens, taken down when it closes or goes.
  useEffect(() => {
    const element = popup.current;

    if (!open || element === null) {
      return undefined;
    }

    element.showPopover();
    entryToFocus(element, enter)?.focus();

    // Off the page while open, the browser has already taken it down and would refuse.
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

/** What a list inside the popup needs from its owner: the keys it answers, and a way to be recognised. */
export type PopupListProps = PropsWithChildren<{
  /** Names the list for assistive technology. */
  label: string;
  /** The list's element, which its owner watches for clicks outside it. */
  ref: RefObject<HTMLDivElement | null>;
  /** Where the keys pressed inside the list take it. */
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}>;
