import { formatInteger, formatPercent, useMessages } from '@i18n';
import { cn } from '@ui';
import { useStore } from 'zustand';
import { selectPreview } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** Where the preview stands, in a few quiet words beside its button. */
export function PreviewStatus() {
  const { t, locale } = useMessages('workspace');
  const preview = useStore(workspaceStore, selectPreview);

  if (preview === null) {
    return null;
  }

  const said = {
    waiting: t('preview.waiting'),
    running: t('preview.running', { percent: formatPercent(preview.progress, locale) }),
    ready: t('preview.ready', {
      from: formatInteger(preview.range.start, locale),
      to: formatInteger(preview.range.end, locale),
    }),
    failed: t('preview.failed'),
  }[preview.status];

  return (
    <span
      data-part="preview-status"
      aria-live="polite"
      title={preview.error ?? undefined}
      className={cn(
        'min-w-0 truncate text-xs tabular-nums',
        preview.status === 'failed' ? 'text-danger' : 'text-muted',
      )}
    >
      {said}
    </span>
  );
}
