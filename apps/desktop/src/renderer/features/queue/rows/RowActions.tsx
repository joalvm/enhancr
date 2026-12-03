import { useMessages } from '@i18n';
import { IconButton } from '@ui';
import { Ban, FolderOpen, RotateCcw, ScrollText, Trash2 } from 'lucide-react';
import { useStore } from 'zustand';
import { allows } from '../lib/status';
import {
  selectCancelJob,
  selectDismissJob,
  selectJobFor,
  selectRetryJob,
  selectRevealJob,
} from '../queue-selectors';
import { queueStore } from '../queue-store';
import { CELL_ACTIONS, type CellProps } from './cells';

type RowActionsProps = CellProps & {
  logOpen: boolean;
  onToggleLog: () => void;
};

/** What can still be done to the job — only what its status allows is on offer. */
export function RowActions({ id, logOpen, onToggleLog }: RowActionsProps) {
  const { t } = useMessages('queue');
  const job = useStore(queueStore, selectJobFor(id));
  const cancel = useStore(queueStore, selectCancelJob);
  const retry = useStore(queueStore, selectRetryJob);
  const dismiss = useStore(queueStore, selectDismissJob);
  const reveal = useStore(queueStore, selectRevealJob);

  if (job === undefined) {
    return null;
  }

  const may = allows(job);

  return (
    <div className={CELL_ACTIONS}>
      {may.reveal ? (
        <IconButton label={t('reveal')} onClick={() => reveal(id)}>
          <FolderOpen aria-hidden="true" size={13} strokeWidth={1.5} />
        </IconButton>
      ) : null}
      {may.cancel ? (
        <IconButton label={t('cancel')} onClick={() => cancel(id)}>
          <Ban aria-hidden="true" size={13} strokeWidth={1.5} />
        </IconButton>
      ) : null}
      {may.retry ? (
        <IconButton label={t('retry')} onClick={() => retry(id)}>
          <RotateCcw aria-hidden="true" size={13} strokeWidth={1.5} />
        </IconButton>
      ) : null}
      {may.remove ? (
        <IconButton label={t('remove')} onClick={() => dismiss(id)}>
          <Trash2 aria-hidden="true" size={13} strokeWidth={1.5} />
        </IconButton>
      ) : null}
      <IconButton label={logOpen ? t('hideLog') : t('log')} onClick={onToggleLog} active={logOpen}>
        <ScrollText aria-hidden="true" size={13} strokeWidth={1.5} />
      </IconButton>
    </div>
  );
}
