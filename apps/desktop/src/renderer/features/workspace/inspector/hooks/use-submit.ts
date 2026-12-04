import { useCallback, useEffect, useRef, useState } from 'react';
import { workspaceStore } from '../../workspace-store';

/** What the main process said to the last hand-over, and through which button. */
export type SubmitAnswer = { start: boolean; added: boolean };

/** How long the answer stays on the button before it goes back to being an offer. */
const ANSWER_MS = 1600;

/**
 * Hands the chain to the queue, once per press: a second press before the
 * first answer does nothing. The answer shows for a moment, then goes.
 */
export function useSubmit(): {
  sending: boolean;
  answer: SubmitAnswer | null;
  send: (start: boolean) => Promise<void>;
} {
  const [sending, setSending] = useState(false);
  const [answer, setAnswer] = useState<SubmitAnswer | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const inFlight = useRef(false);

  // Owns the answer's timer for as long as the buttons are on screen.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const send = useCallback(async (start: boolean) => {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setSending(true);
    setAnswer(null);
    window.clearTimeout(timer.current);

    const added = await workspaceStore.getState().submit(start);

    inFlight.current = false;
    setSending(false);
    setAnswer({ start, added });
    timer.current = window.setTimeout(() => setAnswer(null), ANSWER_MS);
  }, []);

  return { sending, answer, send };
}
