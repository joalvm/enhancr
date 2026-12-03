import type { JobStepKind } from '@contracts';
import { useMessages } from '@i18n';
import { Advanced } from '@ui';
import type { ReactNode } from 'react';
import { InterpolateAdvanced } from './editors/InterpolateAdvanced';
import { InterpolateEditor } from './editors/InterpolateEditor';
import { RestoreAdvanced } from './editors/RestoreAdvanced';
import { RestoreEditor } from './editors/RestoreEditor';
import { UpscaleAdvanced } from './editors/UpscaleAdvanced';
import { UpscaleEditor } from './editors/UpscaleEditor';
import { useStep } from './hooks/use-step';

// What a person decides about each kind of enhancement, and what only an expert
// will ask for — one pair per kind, chosen from typed tables rather than by branching.
const EVERYDAY: Record<JobStepKind, () => ReactNode> = {
  restore: RestoreEditor,
  upscale: UpscaleEditor,
  interpolate: InterpolateEditor,
};

const EXPERT: Record<JobStepKind, () => ReactNode> = {
  restore: RestoreAdvanced,
  upscale: UpscaleAdvanced,
  interpolate: InterpolateAdvanced,
};

/**
 * An enhancement's settings, under its line, for as long as they are open:
 * what anyone may want to change, and the rest folded away under "Advanced".
 */
export function StepBody() {
  const { t } = useMessages('common');
  const { step, expanded } = useStep();
  const Everyday = EVERYDAY[step.kind];
  const Expert = EXPERT[step.kind];

  if (!expanded) {
    return null;
  }

  return (
    <div data-part="step-body" className="mt-2 rounded-md bg-surface-raised p-3">
      <div className="flex flex-col gap-1">
        <Everyday />
      </div>
      <Advanced label={t('advanced')}>
        <Expert />
      </Advanced>
    </div>
  );
}
