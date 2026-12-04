import type { OutputSettings } from '@contracts';
import { useMessages } from '@i18n';
import { Field, NumberInput, Select, SwitchField } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { codecOf, codecOptions, containerOf, containerOptions } from '../../lib/options';
import { selectOutput } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';

function setOutput(change: Partial<OutputSettings>): void {
  workspaceStore.getState().setOutput((current) => ({ ...current, ...change }));
}

/** How the file is made: its format, the encoding, how good it looks for its size, and who does the work. */
export function OutputFormat() {
  const { t, locale, i18n } = useMessages('workspace');
  const output = useStore(workspaceStore, selectOutput);
  const { containers, codecs } = useMemo(() => {
    void locale;
    return { containers: containerOptions(i18n), codecs: codecOptions(i18n) };
  }, [i18n, locale]);

  return (
    <div
      data-part="output-format"
      className="grid grid-cols-2 gap-3 rounded-md bg-surface-raised p-3"
    >
      <Field label={t('result.format')}>
        <Select
          label={t('result.format')}
          options={containers}
          value={output.container}
          onChange={(value) => setOutput({ container: containerOf(value) })}
        />
      </Field>
      <Field label={t('result.encoding')}>
        {/* WebM holds AV1 and VP9 only: there is nothing to choose. */}
        {output.container === 'webm' ? (
          <span className="flex h-control items-center text-sm text-muted">
            {t('result.webmCodecs')}
          </span>
        ) : (
          <Select
            label={t('result.encoding')}
            options={codecs}
            value={output.videoCodec}
            onChange={(value) => setOutput({ videoCodec: codecOf(value) })}
          />
        )}
      </Field>
      <div className="col-span-2">
        <Field label={t('result.quality')} hint={t('result.qualityHint')}>
          <NumberInput
            label={t('result.quality')}
            value={output.quality}
            range={{ min: 1, max: 51 }}
            onChange={(quality) => setOutput({ quality })}
          />
        </Field>
      </div>
      <div className="col-span-2">
        <SwitchField
          label={t('result.hardware')}
          hint={t('result.hardwareHint')}
          checked={output.hardwareEncoder}
          onChange={(hardwareEncoder) => setOutput({ hardwareEncoder })}
        />
      </div>
    </div>
  );
}
