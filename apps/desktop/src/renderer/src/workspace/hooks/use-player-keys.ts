import { useEffect } from 'react';
import type { Player } from './player-context';

/** Keys that must keep their meaning inside a field or on a button. */
function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName))
  );
}

/** Player keys anywhere on the workspace: space plays, arrows step frame by frame. */
export function usePlayerKeys(player: Player): void {
  const { toggle, step } = player;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        toggle();

        return;
      }

      const frames = event.shiftKey ? 10 : 1;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-frames);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(frames);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, step]);
}
