import { formatFrameRate, useMessages } from '@i18n';
import { Button, Thumbnail } from '@ui';
import { Fragment } from 'react';
import { useStore } from 'zustand';
import { basename, formatSize, mediaUrl, qualityLabel } from '../../../../media/format';
import { useOpenVideo } from '../../hooks/use-open-video';
import { selectProbe, selectSource } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

/** The video going in: a frame of it, its name, and in figures its size, rate and weight. */
export function SourceCard() {
  const { t, locale } = useMessages('workspace');
  const source = useStore(workspaceStore, selectSource);
  const probe = useStore(workspaceStore, selectProbe);
  const openVideo = useOpenVideo();

  if (source === null) {
    return null;
  }

  const facts = [
    qualityLabel(probe?.height ?? null),
    probe?.fps == null ? null : t('facts.fps', { rate: formatFrameRate(probe.fps, locale) }),
    probe?.sizeBytes == null ? null : formatSize(probe.sizeBytes, locale),
  ].filter((fact) => fact !== null);

  return (
    <div
      data-part="source-card"
      className="flex items-center gap-2.5 rounded-md bg-surface-raised p-2.5"
    >
      <Thumbnail src={mediaUrl(source)} at={1} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="text-2xs text-muted">{t('source.title')}</div>
        <div title={source} className="truncate text-sm text-primary">
          {basename(source)}
        </div>
        {facts.length === 0 ? null : (
          // Each figure whole and the air between them narrow: what does not fit breaks between
          // figures, never inside one.
          <div
            data-part="source-card-facts"
            className="flex flex-wrap gap-x-1 gap-y-0 font-mono text-2xs text-muted tabular-nums"
          >
            {facts.map((fact, index) => (
              <Fragment key={fact}>
                {index === 0 ? null : (
                  <span aria-hidden="true" className="text-faint">
                    ·
                  </span>
                )}
                <span className="whitespace-nowrap">{fact}</span>
              </Fragment>
            ))}
          </div>
        )}
      </div>
      <Button variant="ghost" onClick={() => void openVideo()}>
        {t('source.change')}
      </Button>
    </div>
  );
}
