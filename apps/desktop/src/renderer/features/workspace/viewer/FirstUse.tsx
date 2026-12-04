import { useMessages } from '@i18n';
import { DropZone } from './DropZone';

const STEPS = ['open', 'choose', 'run'] as const;

type FirstUseProps = {
  dragging: boolean;
};

/** The stage before any video: where it goes, and the three things the app is for. */
export function FirstUse({ dragging }: FirstUseProps) {
  const { t } = useMessages('workspace');

  return (
    <section
      data-part="first-use"
      className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto bg-backdrop p-8"
    >
      <DropZone dragging={dragging} />
      <ol className="grid w-full max-w-150 grid-cols-3 gap-3">
        {STEPS.map((step, index) => (
          <li key={step} className="flex flex-col gap-1.5 rounded-md bg-surface p-4">
            <span className="font-mono text-xs text-muted">{index + 1}</span>
            <span className="text-sm font-emphasis text-primary">
              {t(`first.steps.${step}.title`)}
            </span>
            <span className="text-xs leading-relaxed text-muted">
              {t(`first.steps.${step}.text`)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
