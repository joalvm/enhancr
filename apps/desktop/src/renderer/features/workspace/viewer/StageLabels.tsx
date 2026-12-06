import { formatFrameRate, useMessages } from '@i18n';
import { PictureLabel } from '@ui';
import { useStore } from 'zustand';
import { qualityLabel } from '../../../media/format';
import { useStages } from '../hooks/use-stages';
import { NO_FACTS } from '../lib/facts';
import { selectView } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** What each side of the picture is, written on it: `Original 480p`, `Resultado 960p · 60 fps`. */
export function StageLabels() {
  const { t, locale } = useMessages('workspace');
  const view = useStore(workspaceStore, selectView);
  const stages = useStages();
  const source = stages[0] ?? NO_FACTS;
  const result = stages.at(-1) ?? NO_FACTS;
  const resultFacts = [
    qualityLabel(result.height),
    result.fps === null ? null : t('facts.fps', { rate: formatFrameRate(result.fps, locale) }),
  ].filter((part) => part !== null);

  return (
    <>
      {view === 'result' ? null : (
        <PictureLabel side="start">
          {t('viewer.originalLabel')}{' '}
          <span className="text-label-muted">{qualityLabel(source.height)}</span>
        </PictureLabel>
      )}
      {view === 'original' ? null : (
        <PictureLabel side="end">
          {t('viewer.resultLabel')}{' '}
          <span className="text-label-muted">{resultFacts.join(' · ')}</span>
        </PictureLabel>
      )}
    </>
  );
}
