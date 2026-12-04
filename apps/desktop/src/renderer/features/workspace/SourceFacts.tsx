import { formatFrameRate, useMessages } from '@i18n';
import { useStore } from 'zustand';
import { basename, formatDuration } from '../../media/format';
import { selectProbe, selectSource } from './workspace-selectors';
import { workspaceStore } from './workspace-store';

/**
 * The video on the stage, as a window title names its document: the file
 * name, and in figures what it is — size, frame rate and length. With no
 * video the title bar says so.
 */
export function SourceFacts() {
  const { t, locale } = useMessages('workspace');
  const source = useStore(workspaceStore, selectSource);
  const probe = useStore(workspaceStore, selectProbe);

  if (source === null) {
    return (
      <div data-part="source-facts" className="min-w-0 text-sm text-muted">
        {t('chain.noVideo')}
      </div>
    );
  }

  const facts = [
    probe === null ? null : `${String(probe.width)}×${String(probe.height)}`,
    probe?.fps == null ? null : t('facts.fps', { rate: formatFrameRate(probe.fps, locale) }),
    probe?.durationSeconds == null ? null : formatDuration(probe.durationSeconds),
  ].filter((fact) => fact !== null);

  return (
    <div data-part="source-facts" className="flex min-w-0 items-baseline gap-2 overflow-hidden">
      <span title={source} className="truncate text-sm whitespace-nowrap text-primary">
        {basename(source)}
      </span>
      {facts.length === 0 ? null : (
        <span className="shrink-0 font-mono text-2xs whitespace-nowrap text-muted tabular-nums">
          {facts.join(' · ')}
        </span>
      )}
    </div>
  );
}
