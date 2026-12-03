import { useMessages } from '@i18n';
import { Field, NumberInput, Select, SwitchField } from '@ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { codecOf, codecOptions } from '../lib/options';
import { selectOutput, selectPatchOutput } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** How the result file is made: the encoding, how good it looks for its size, and who does the work. */
export function ResultAdvanced() {
  const { t, locale, i18n } = useMessages('workspace');
  const output = useStore(workspaceStore, selectOutput);
  const setOutput = useStore(workspaceStore, selectPatchOutput);
  const codecs = useMemo(() => {
    void locale;
    return codecOptions(i18n);
  }, [i18n, locale]);

  // WebM holds AV1 and VP9 only: there is nothing to choose.
  const encoding =
    output.container === 'webm' ? (
      <span className="text-sm text-muted">{t('result.webmCodecs')}</span>
    ) : (
      <Select
        label={t('result.encoding')}
        options={codecs}
        value={output.videoCodec}
        onChange={(value) => setOutput((current) => ({ ...current, videoCodec: codecOf(value) }))}
      />
    );

  return (
    <div data-part="result-advanced" className="grid grid-cols-2 gap-x-3 gap-y-3">
      <Field label={t('result.encoding')}>{encoding}</Field>
      <Field label={t('result.quality')} hint={t('result.qualityHint')}>
        <NumberInput
          label={t('result.quality')}
          value={output.quality}
          range={{ min: 1, max: 51 }}
          onChange={(quality) => setOutput((current) => ({ ...current, quality }))}
        />
      </Field>
      <div className="col-span-2">
        <SwitchField
          label={t('result.hardware')}
          hint={t('result.hardwareHint')}
          checked={output.hardwareEncoder}
          onChange={(hardwareEncoder) => setOutput((current) => ({ ...current, hardwareEncoder }))}
        />
      </div>
    </div>
  );
}
