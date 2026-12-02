import type { KeyboardEvent, KeyboardEventHandler, RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { matched, walked } from '../lib/popup-nav';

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

/** Letters typed within this time count as one word to look for. */
const TYPING_MS = 500;

function entriesOf(list: HTMLDivElement): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>('[data-option]')];
}

/** Where the focus is among the entries; nowhere when it is on none of them. */
function focusedIn(entries: readonly HTMLElement[]): number {
  const active = document.activeElement;

  return active instanceof HTMLElement ? entries.indexOf(active) : -1;
}

/** Arrows, Home and End move the focus; true when the key was one of them. */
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

/** The word typed so far once this key joins it; null for a key that types no letter. */
function typedWith(typed: Typed, key: string, now: number): Typed | null {
  if (key.length !== 1 || key === ' ') {
    return null;
  }

  const text = now - typed.at < TYPING_MS ? `${typed.text}${key}` : key;

  return { text, at: now };
}

/**
 * What an open list does about the world around it: the keys pressed inside it
 * walk it and leave it, and a click anywhere else takes it away. The keys it
 * answers never reach the window, where the player is listening for them.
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
      close(); // focus is already on its way to the next control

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
