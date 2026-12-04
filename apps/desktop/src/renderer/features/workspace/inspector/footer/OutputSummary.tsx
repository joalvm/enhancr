import { useMessages } from '@i18n';
import { useStore } from 'zustand';
import { useStages } from '../../hooks/use-stages';
import { outputFacts } from '../../lib/output';
import { NO_FACTS } from '../../lib/stages';
import { selectOutput } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

/** The file that comes out, in figures — `1708×960 · 60 fps · MKV · H.265`. */
export function OutputSummary() {
  const { t, locale, i18n } = useMessages('workspace');
  const stages = useStages();
  const output = useStore(workspaceStore, selectOutput);
  const facts = outputFacts(stages.at(-1) ?? NO_FACTS, output, i18n, locale);

  return (
    <div data-part="output-summary" className="flex items-baseline justify-between gap-2">
      <h3 className="shrink-0 text-sm font-heading text-primary">{t('result.title')}</h3>
      <span title={facts} className="truncate font-mono text-2xs text-secondary tabular-nums">
        {facts}
      </span>
    </div>
  );
}
