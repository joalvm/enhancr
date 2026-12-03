import type { VideoProbe } from '@contracts';
import { type I18nInstance, type Locale, useMessages } from '@i18n';
import { useStore } from 'zustand';
import { basename, formatDuration } from '../../media/format';
import { formatFacts, sourceFacts } from './lib/stages';
import { selectProbe, selectSource } from './workspace-selectors';
import { workspaceStore } from './workspace-store';

/** `854×480 · 23.976 fps · 24:13` — size, rate and length; whatever the file does not declare is left out. */
function headline(probe: VideoProbe | null, i18n: I18nInstance, locale: Locale): string[] {
  if (probe === null) {
    return [];
  }

  const facts = formatFacts({ ...sourceFacts(probe), frames: null }, '', i18n, locale)
    .split(' · ')
    .filter((part) => part !== '');
  const length = probe.durationSeconds === null ? null : formatDuration(probe.durationSeconds);

  return length === null ? facts : [...facts, length];
}

/** The video on the stage, as a window title says its document: its name, then what it is. */
export function SourceFacts() {
  const { t, locale, i18n } = useMessages('shell');
  const source = useStore(workspaceStore, selectSource);
  const probe = useStore(workspaceStore, selectProbe);
  const facts = headline(probe, i18n, locale);

  return (
    <div data-part="source-facts" className="flex min-w-0 items-baseline gap-2 text-xs">
      <span
        title={source ?? undefined}
        className={source === null ? 'truncate text-muted' : 'truncate text-secondary'}
      >
        {source === null ? t('titlebar.noVideo') : basename(source)}
      </span>
      {facts.length === 0 ? null : (
        <span className="shrink-0 text-muted tabular-nums">{facts.join(' · ')}</span>
      )}
    </div>
  );
}
