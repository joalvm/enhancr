import { useEffect, useRef } from 'react';

/** Runs an action when a key matches, anywhere in the window, for as long as the caller is on screen. */
export function useShortcut(matches: (event: KeyboardEvent) => boolean, run: () => void): void {
  // The latest action and test, read when the key arrives; the listener itself never changes.
  const latest = useRef({ matches, run });

  useEffect(() => {
    latest.current = { matches, run };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!latest.current.matches(event)) {
        return;
      }

      event.preventDefault();
      latest.current.run();
    };

    // Owns one listener for the caller's whole life.
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
