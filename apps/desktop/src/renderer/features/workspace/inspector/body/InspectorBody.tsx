import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { selectSource, selectStepCount } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { AddStep } from './AddStep';
import { SourceCard } from './SourceCard';
import { StepCards } from './StepCards';

/** The part that scrolls: the video going in, then the enhancements — or a word, while there are none. */
export function InspectorBody() {
  const { t } = useMessages('workspace');
  const source = useStore(workspaceStore, selectSource);
  const count = useStore(workspaceStore, selectStepCount);

  return (
    <div
      data-part="inspector-body"
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
    >
      {source === null ? null : <SourceCard />}
      {count === 0 ? (
        <p data-part="chain-empty" className="px-0.5 py-2 text-xs text-muted">
          {t('chain.empty')}
        </p>
      ) : (
        <StepCards />
      )}
      <AddStep />
    </div>
  );
}
