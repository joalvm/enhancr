import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Button } from '../../components/ui/Button';
import type { SubmitBlock } from '../lib/steps';
import { selectSubmit, selectSubmitBlock } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** What the button says for a moment after the main process answered. */
type Answer = 'none' | 'added' | 'refused';

const ANSWER_LABEL: Record<Answer, string> = {
  none: msg.submit.add,
  added: msg.submit.added,
  refused: msg.submit.failed,
};

/** What stands beside the button while the chain cannot be queued yet, in a person's words. */
const BLOCK_LABEL: Record<SubmitBlock, string> = {
  needsVideo: msg.submit.needsVideo,
  needsStep: msg.submit.needsStep,
  needsFix: msg.submit.needsFix,
};

/** How long the answer stays on the button before it goes back to being an offer. */
const ANSWER_MS = 1600;

/**
 * The chain's last act: hand it, with the video, to the queue. The chain stays
 * as it was, so the same work can be queued for the next video. Until it is
 * ready, the reason sits beside the button in plain words.
 */
export function SubmitArea() {
  const block = useStore(workspaceStore, selectSubmitBlock);
  const submit = useStore(workspaceStore, selectSubmit);
  const [sending, setSending] = useState(false);
  const [answer, setAnswer] = useState<Answer>('none');
  const timer = useRef<number | undefined>(undefined);
  // A second click before the first answer must not queue the job twice.
  const inFlight = useRef(false);

  // Owns the answer's timer for as long as the area is on screen.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const add = async () => {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setSending(true);
    setAnswer('none');
    window.clearTimeout(timer.current);

    const added = await submit();

    inFlight.current = false;
    setSending(false);
    setAnswer(added ? 'added' : 'refused');
    timer.current = window.setTimeout(() => setAnswer('none'), ANSWER_MS);
  };

  return (
    <div
      data-part="submit-area"
      aria-live="polite"
      className="hairline-t flex shrink-0 items-center justify-end gap-3 px-3 py-2.5"
    >
      <span className="min-w-0 flex-1 text-xs text-muted">
        {block === null ? null : BLOCK_LABEL[block]}
      </span>
      <Button variant="primary" onClick={() => void add()} disabled={block !== null || sending}>
        {ANSWER_LABEL[answer]}
      </Button>
    </div>
  );
}
