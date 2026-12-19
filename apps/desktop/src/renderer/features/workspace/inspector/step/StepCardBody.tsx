import type { JobStepKind } from '@contracts';
import type { ReactNode } from 'react';
import { InterpolateEditor } from '../editors/InterpolateEditor';
import { RestoreEditor } from '../editors/RestoreEditor';
import { UpscaleEditor } from '../editors/UpscaleEditor';
import { useStep } from '../hooks/use-step';

// What a person decides about each kind of enhancement — one editor per kind, from a typed table.
const EDITOR: Record<JobStepKind, () => ReactNode> = {
  restore: RestoreEditor,
  upscale: UpscaleEditor,
  interpolate: InterpolateEditor,
};

/** An enhancement's settings, under its line, while the card is open. */
export function StepCardBody() {
  const { step } = useStep();
  // The standalone kinds have no editor of their own yet, and the UI cannot create one.
  const Editor = EDITOR[step.kind as JobStepKind];

  return (
    <div
      data-part="step-card-body"
      className="mx-2.5 mb-2.5 flex flex-col gap-2.5 pt-2.5 hairline-t"
    >
      <Editor />
    </div>
  );
}
