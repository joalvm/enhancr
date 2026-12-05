import { useMessages } from '@i18n';
import { CircleAlert } from 'lucide-react';
import type { SubmitBlock } from '../../lib/submit-block';

type SubmitHintProps = {
  /** What keeps the chain from being processed. */
  block: SubmitBlock;
};

/** Why the buttons below cannot be pressed yet, in plain words. */
export function SubmitHint({ block }: SubmitHintProps) {
  const { t } = useMessages('workspace');

  return (
    <p data-part="submit-hint" className="flex items-center gap-2 text-xs text-secondary">
      <CircleAlert aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
      {t(`submit.${block}`)}
    </p>
  );
}
