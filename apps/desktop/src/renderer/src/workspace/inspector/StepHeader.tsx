import { msg } from '../../app/messages';
import { DisclosureButton } from '../../components/ui/DisclosureButton';
import { changedFacts, NO_FACTS } from '../lib/stages';
import { modelFor, stepSummary } from '../lib/summary';
import { ChainBadge } from './ChainBadge';
import { useChain } from './hooks/use-chain';
import { useStep } from './hooks/use-step';
import { StepActions } from './StepActions';

/** An enhancement's line on the chain: its number, what it does, and what it changes about the video. */
export function StepHeader() {
  const { index, expanded, setExpanded, step } = useStep();
  const { facts, catalog } = useChain();
  const changed = changedFacts(facts[index] ?? NO_FACTS, facts[index + 1] ?? NO_FACTS);
  const summary = stepSummary(step, modelFor(step, catalog));

  return (
    <div data-part="step-header" className="group">
      <div className="flex h-control-sm items-center gap-2">
        <ChainBadge>{index + 1}</ChainBadge>
        <div className="min-w-0 flex-1">
          <DisclosureButton expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {msg.step.name[step.kind]}
          </DisclosureButton>
        </div>
        <StepActions />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span title={summary} className="min-w-0 truncate text-xs text-secondary">
          {summary}
        </span>
        {changed === null ? null : (
          <span title={changed} className="shrink-0 text-xs text-accent tabular-nums">
            {changed}
          </span>
        )}
      </div>
    </div>
  );
}
