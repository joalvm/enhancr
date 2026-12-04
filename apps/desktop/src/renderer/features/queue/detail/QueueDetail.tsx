import { useMessages } from '@i18n';
import { LinkButton } from '@ui';
import { useStore } from 'zustand';
import { basename } from '../../../media/format';
import { selectJobFor, selectLogOpen, selectMode, selectShown } from '../queue-selectors';
import { queueStore } from '../queue-store';
import { QueueDetailActions } from './QueueDetailActions';
import { QueueDetailFacts } from './QueueDetailFacts';
import { QueueDetailHead } from './QueueDetailHead';
import { QueueLog } from './QueueLog';

const PANEL =
  'flex min-h-0 min-w-90 max-w-inspector-max shrink grow basis-inspector flex-col hairline-l bg-surface';

/** Everything about the chosen job beside the list: how it stands, what it is, what can be done to it. */
export function QueueDetail() {
  const { t } = useMessages('queue');
  const selected = useStore(queueStore, selectShown);
  const job = useStore(queueStore, selectJobFor(selected ?? ''));
  const mode = useStore(queueStore, selectMode);
  const logOpen = useStore(queueStore, selectLogOpen);

  if (job === undefined) {
    return (
      <aside data-part="queue-detail" className={PANEL}>
        <p className="m-auto px-6 text-center text-sm text-muted">{t('pick')}</p>
      </aside>
    );
  }

  return (
    <aside data-part="queue-detail" className={PANEL}>
      <header className="hairline-b flex h-panelhead shrink-0 items-center px-4">
        <h2 title={job.spec.inputPath} className="truncate text-md font-heading text-primary">
          {basename(job.spec.inputPath)}
        </h2>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <QueueDetailHead job={job} mode={mode} />
        <QueueDetailFacts job={job} />
        <div className="flex flex-col gap-2">
          <LinkButton expanded={logOpen} onClick={() => queueStore.getState().setLogOpen(!logOpen)}>
            {t('log')}
          </LinkButton>
          {logOpen ? <QueueLog id={job.spec.id} /> : null}
        </div>
      </div>
      <QueueDetailActions job={job} mode={mode} />
    </aside>
  );
}
