import { FileOutput } from 'lucide-react';
import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Advanced } from '../../components/ui/Advanced';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { PathField } from '../../components/ui/PathField';
import { Select } from '../../components/ui/Select';
import { useOutputFolder } from '../../shell/hooks/use-output-folder';
import { CONTAINER_OPTIONS, containerOf } from '../lib/options';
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
  const stages = useStages();
  const output = useStore(workspaceStore, selectOutput);
  const setOutput = useStore(workspaceStore, selectPatchOutput);
  const { folder, change, open } = useOutputFolder();
  const result = stages.at(-1) ?? NO_FACTS;

  return (
    <footer
      data-part="result"
      className="hairline-t flex shrink-0 flex-col gap-2 overflow-y-auto px-3 pt-2 pb-3"
    >
      <div className="relative flex h-control-sm min-w-0 items-center gap-2 pl-8">
        <ChainBadge>
          <FileOutput aria-hidden="true" size={11} strokeWidth={1.5} />
        </ChainBadge>
        <h2 className="shrink-0 text-sm font-emphasis text-primary">{msg.result.title}</h2>
        {/* What the video becomes is worth showing as soon as anything about it is known. */}
        {knownFacts(result) ? (
          <span className="min-w-0 truncate text-xs text-muted tabular-nums">
            {formatFacts(result, msg.facts.unknown)}
          </span>
        ) : null}
      </div>
      <Field label={msg.result.format}>
        <Select
          label={msg.result.format}
          options={CONTAINER_OPTIONS}
          value={output.container}
          onChange={(value) =>
            setOutput((current) => ({ ...current, container: containerOf(value) }))
          }
        />
      </Field>
      <PathField label={msg.result.saveTo} value={folder} empty={msg.settings.notFound}>
        <Button onClick={() => void change()}>{msg.result.change}</Button>
        <Button onClick={() => void open()}>{msg.result.openFolder}</Button>
      </PathField>
      <Advanced label={msg.common.advanced}>
        <ResultAdvanced />
      </Advanced>
    </footer>
  );
}
