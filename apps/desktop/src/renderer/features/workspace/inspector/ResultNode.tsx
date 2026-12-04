import { useMessages } from '@i18n';
import { Advanced, Button, Field, PathField, Select } from '@ui';
import { FileOutput } from 'lucide-react';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { useOutputFolder } from '../../../shell/hooks/use-output-folder';
import { containerOf, containerOptions } from '../lib/options';
import { formatFacts, knownFacts, NO_FACTS } from '../lib/stages';
import { selectOutput, selectPatchOutput } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';
import { ChainBadge } from './ChainBadge';
import { useStages } from './hooks/use-stages';
import { ResultAdvanced } from './ResultAdvanced';

/**
 * Where the video leaves the chain: what the file will be and where it will be
 * put. It stays at the bottom of the panel whatever the chain above it holds,
 * within a share of the panel's height the stylesheet sets, so the chain above
 * always keeps room of its own.
 */
export function ResultNode() {
  const { t, locale, i18n } = useMessages('workspace');
  const { t: ts } = useMessages('settings');
  const { t: tc } = useMessages('common');
  const stages = useStages();
  const output = useStore(workspaceStore, selectOutput);
  const setOutput = useStore(workspaceStore, selectPatchOutput);
  const { folder, change, open } = useOutputFolder();
  const result = stages.at(-1) ?? NO_FACTS;
  const containers = useMemo(() => {
    void locale;
    return containerOptions(i18n);
  }, [i18n, locale]);

  return (
    <footer
      data-part="result"
      className="hairline-t flex shrink-0 flex-col gap-2 overflow-y-auto px-3 pt-2 pb-3"
    >
      <div className="relative flex h-control-sm min-w-0 items-center gap-2 pl-8">
        <ChainBadge>
          <FileOutput aria-hidden="true" size={11} strokeWidth={1.5} />
        </ChainBadge>
        <h2 className="shrink-0 text-sm font-emphasis text-primary">{t('result.title')}</h2>
        {/* What the video becomes is worth showing as soon as anything about it is known. */}
        {knownFacts(result) ? (
          <span className="min-w-0 truncate font-mono text-xs text-muted tabular-nums">
            {formatFacts(result, t('facts.unknown'), i18n, locale)}
          </span>
        ) : null}
      </div>
      <Field label={t('result.format')}>
        <Select
          label={t('result.format')}
          options={containers}
          value={output.container}
          onChange={(value) =>
            setOutput((current) => ({ ...current, container: containerOf(value) }))
          }
        />
      </Field>
      <PathField label={t('result.saveTo')} value={folder} empty={ts('notFound')}>
        <Button onClick={() => void change()}>{t('result.change')}</Button>
        <Button onClick={() => void open()}>{t('result.openFolder')}</Button>
      </PathField>
      <Advanced label={tc('advanced')}>
        <ResultAdvanced />
      </Advanced>
    </footer>
  );
}
