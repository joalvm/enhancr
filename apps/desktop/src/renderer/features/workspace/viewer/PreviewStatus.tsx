import { formatInteger, formatPercent, useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { selectPreview } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** Where the preview stands, in a few quiet words beside its button. */
export function PreviewStatus() {
  const { t, locale } = useMessages('workspace');
  const { t: te } = useMessages('errors');
  const preview = useStore(workspaceStore, selectPreview);

  if (preview === null) {
    return null;
  }

  const said =
    preview.status === 'failed' && preview.errorCode !== null
      ? te(preview.errorCode)
      : {
          waiting: t('preview.waiting'),
          running: t('preview.running', { percent: formatPercent(preview.progress, locale) }),
          ready: t('preview.ready', {
            from: formatInteger(preview.range.start, locale),
            to: formatInteger(preview.range.end, locale),
          }),
          failed: t('preview.failed'),
        }[preview.status];
  // The line is clipped to one row: hovering reads the whole sentence, over what the backend said.
  const whole = [said, preview.error].filter((part) => part !== null).join('\n');

  return (
    <span
      data-part="preview-status"
      aria-live="polite"
      title={whole === said ? undefined : whole}
      className={cn(
        'min-w-0 truncate text-xs tabular-nums',
        preview.status === 'failed' ? 'text-danger' : 'text-muted',
      )}
    >
      {said}
    </span>
  );
}
