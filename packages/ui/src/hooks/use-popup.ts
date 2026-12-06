import type { KeyboardEvent, KeyboardEventHandler, RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { CHOOSABLE, matched, walked } from '../lib/popup-nav';

type PopupHost = {
  /** Whether the list is showing. */
  open: boolean;
  /** The button the list hangs from and comes back to. */
  anchor: RefObject<HTMLElement | null>;
  /** Takes the list off screen; focus is not touched. */
  close: () => void;
};

type PopupKeys = {
  /** The list's own element, which carries the keys and tells a click inside from one outside. */
  list: RefObject<HTMLDivElement | null>;
  /** Goes on the list: every key it answers is kept from the rest of the window. */
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
};

type Typed = {
  text: string;
  at: number;
};

const TYPING_MS = 500;

function entriesOf(list: HTMLDivElement): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>(CHOOSABLE)];
}

function focusedIn(entries: readonly HTMLElement[]): number {
  const active = document.activeElement;

  return active instanceof HTMLElement ? entries.indexOf(active) : -1;
}

function walk(event: KeyboardEvent<HTMLDivElement>, entries: readonly HTMLElement[]): boolean {
  const to = walked(event.key, focusedIn(entries), entries.length);

  if (to === null) {
    return false;
  }

  event.preventDefault();
  event.stopPropagation();
  entries[to]?.focus();

  return true;
}

function typedWith(typed: Typed, key: string, now: number): Typed | null {
  if (key.length !== 1 || key === ' ') {
    return null;
  }

  const text = now - typed.at < TYPING_MS ? `${typed.text}${key}` : key;

  return { text, at: now };
}

/**
 * Keyboard navigation and outside-dismiss lifecycle for anchored popups.
 */
export function usePopup({ open, anchor, close }: PopupHost): PopupKeys {
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef<Typed>({ text: '', at: 0 });

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      const inside =
        target instanceof Node &&
        (list.current?.contains(target) === true || anchor.current?.contains(target) === true);

      if (!inside) {
        close();
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('blur', close);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('blur', close);
    };
  }, [open, anchor, close]);

  const onKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    const entries = entriesOf(event.currentTarget);

    if (walk(event, entries)) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      anchor.current?.focus();

      return;
    }

    if (event.key === 'Tab') {
      close();

      return;
    }

    const word = typedWith(typed.current, event.key, Date.now());

    if (word === null) {
      return;
    }

    event.stopPropagation();
    typed.current = word;

    const labels = entries.map((entry) => entry.getAttribute('data-label') ?? '');
    const found = matched(labels, word.text, focusedIn(entries));

    entries[found ?? -1]?.focus();
  };

  return { list, onKeyDown };
}
