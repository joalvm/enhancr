import { useMessages } from '@i18n';
import { Button } from '@ui';
import { useStore } from 'zustand';
import { useShortcut } from '../../hooks/use-shortcut';
import { isChord } from '../../lib/keys';
import { selectSubmitBlock } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { type SubmitAnswer, useSubmit } from '../hooks/use-submit';

type Label = 'submit.queue' | 'submit.now' | 'submit.added' | 'submit.failed';

/** What a button says: its offer, or for a moment the answer to its last press. */
function labelOf(start: boolean, answer: SubmitAnswer | null): Label {
  if (answer?.start !== start) {
    return start ? 'submit.now' : 'submit.queue';
  }

  return answer.added ? 'submit.added' : 'submit.failed';
}

function isSubmitChord(event: KeyboardEvent): boolean {
  return isChord(event, 'enter');
}

/**
 * The chain's last act: hand it, with the video, to the queue — to wait its
 * turn, or to start now (Ctrl+Enter). The chain stays as it was, so the same
 * work can be queued for the next video.
 */
export function SubmitButtons() {
  const { t } = useMessages('workspace');
  const block = useStore(workspaceStore, selectSubmitBlock);
  const { sending, answer, send } = useSubmit();
  const blocked = block !== null || sending;

  useShortcut(isSubmitChord, () => {
    if (!blocked) {
      void send(true);
    }
  });

  return (
    <div data-part="submit-buttons" aria-live="polite" className="flex gap-2">
      <div className="min-w-0 flex-4">
        <Button size="lg" width="fill" disabled={blocked} onClick={() => void send(false)}>
          {t(labelOf(false, answer))}
        </Button>
      </div>
      <div className="min-w-0 flex-5">
        <Button
          variant="primary"
          size="lg"
          width="fill"
          disabled={blocked}
          onClick={() => void send(true)}
        >
          {t(labelOf(true, answer))}
          {block === null ? (
            <span className="font-mono text-3xs opacity-75">{t('submit.shortcut')}</span>
          ) : null}
        </Button>
      </div>
    </div>
  );
}
