import type { JobStepKind } from '@contracts';
import { useMessages } from '@i18n';
import { CardButton, Chip, cn, IconTile, Switch } from '@ui';
import { Activity, type LucideIcon, Maximize2, Sparkles } from 'lucide-react';
import { useStore } from 'zustand';
import { modelFor, stepSummary } from '../../../../shell/job-summary';
import { modelsStore, selectCatalog } from '../../../../shell/models-store';
import { changeOf } from '../../lib/change';
import { selectIsOn } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { useStep } from '../hooks/use-step';
import { useStepFacts } from '../hooks/use-step-facts';
import { StepGrip } from './StepGrip';

const ICON: Record<JobStepKind, LucideIcon> = {
  restore: Sparkles,
  upscale: Maximize2,
  interpolate: Activity,
};

type StepCardHeadProps = {
  /** The grip was pressed: the card may now be dragged. */
  onGrab: () => void;
};

/** An enhancement's line: grip, what it is and does, what it changes, and its switch. */
export function StepCardHead({ onGrab }: StepCardHeadProps) {
  const { t, locale, i18n } = useMessages('workspace');
  const { id, open, step } = useStep();
  const on = useStore(workspaceStore, selectIsOn(id));
  const catalog = useStore(modelsStore, selectCatalog);
  const { before, after } = useStepFacts();
  const name = t(`step.name.${step.kind}`);
  const summary = on ? stepSummary(step, modelFor(step, catalog), i18n) : t('step.off');
  const change = changeOf(before, after, i18n, locale);
  const Icon = ICON[step.kind];

  return (
    <div data-part="step-card-head" className="flex items-center gap-2.5 p-2.5">
      <StepGrip onGrab={onGrab} />
      <IconTile>
        <Icon aria-hidden="true" size={15} strokeWidth={1.6} />
      </IconTile>
      <CardButton
        look="plain"
        expanded={open}
        onClick={() => workspaceStore.getState().toggleOpen(id)}
      >
        <span className="flex min-w-0 flex-col">
          <span
            className={cn('truncate text-sm font-emphasis', on ? 'text-primary' : 'text-secondary')}
          >
            {name}
          </span>
          <span title={summary} className="truncate text-xs text-muted">
            {summary}
          </span>
        </span>
      </CardButton>
      {change === null ? null : <Chip>{change}</Chip>}
      <Switch
        label={t('chain.apply')}
        checked={on}
        onChange={(next) => workspaceStore.getState().setOn(id, next)}
      />
    </div>
  );
}
