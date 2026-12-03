import { useEffect } from 'react';
import type { Player } from './player-context';

/** Keys that must keep their meaning inside a field or on a button. */
function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName))
  );
}

const STEP_DIRECTION: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

function applyPlayerKey(event: KeyboardEvent, toggle: () => void, step: (n: number) => void): void {
  if (event.code === 'Space') {
    event.preventDefault();
    toggle();

    return;
  }

  const direction = STEP_DIRECTION[event.key] ?? 0;

  if (direction === 0) {
    return;
  }

  event.preventDefault();
  step(direction * (event.shiftKey ? 10 : 1));
}

/** Player keys anywhere on the workspace: space plays, arrows step frame by frame. */
export function usePlayerKeys(player: Player): void {
  const { toggle, step } = player;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      applyPlayerKey(event, toggle, step);
    };
    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, step]);
}
