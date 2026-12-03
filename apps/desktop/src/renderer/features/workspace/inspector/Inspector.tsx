import { useMessages } from '@i18n';
import { Chain } from './Chain';
import { ResultNode } from './ResultNode';
import { StepCount } from './StepCount';
import { SubmitArea } from './SubmitArea';

/**
 * The chain: what will be done to the video on the stage, from the video to the
 * result. The video and the enhancements scroll; the result and the way to
 * start never leave the screen.
 */
export function Inspector() {
  const { t } = useMessages('workspace');

  return (
    <aside data-part="inspector" className="flex h-full min-h-0 flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center justify-between px-3">
        <h1 className="text-md font-heading text-primary">{t('chain.title')}</h1>
        <StepCount />
      </header>
      <div data-part="chain-scroll" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <Chain />
      </div>
      <ResultNode />
      <SubmitArea />
    </aside>
  );
}
