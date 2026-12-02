import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { Field } from '../../components/ui/Field';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { SwitchField } from '../../components/ui/SwitchField';
import { CODEC_OPTIONS, codecOf } from '../lib/options';
import { selectOutput, selectPatchOutput } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** How the result file is made: the encoding, how good it looks for its size, and who does the work. */
export function ResultAdvanced() {
  const output = useStore(workspaceStore, selectOutput);
  const setOutput = useStore(workspaceStore, selectPatchOutput);

  // WebM holds AV1 and VP9 only: there is nothing to choose.
  const encoding =
    output.container === 'webm' ? (
      <span className="text-sm text-muted">{msg.result.webmCodecs}</span>
    ) : (
      <Select
        label={msg.result.encoding}
        options={CODEC_OPTIONS}
        value={output.videoCodec}
        onChange={(value) => setOutput((current) => ({ ...current, videoCodec: codecOf(value) }))}
      />
    );

  return (
    <div data-part="result-advanced" className="grid grid-cols-2 gap-x-3 gap-y-3">
      <Field label={msg.result.encoding}>{encoding}</Field>
      <Field label={msg.result.quality} hint={msg.result.qualityHint}>
        <NumberInput
          label={msg.result.quality}
          value={output.quality}
          range={{ min: 1, max: 51 }}
          onChange={(quality) => setOutput((current) => ({ ...current, quality }))}
        />
      </Field>
      <div className="col-span-2">
        <SwitchField
          label={msg.result.hardware}
          hint={msg.result.hardwareHint}
          checked={output.hardwareEncoder}
          onChange={(hardwareEncoder) => setOutput((current) => ({ ...current, hardwareEncoder }))}
        />
      </div>
    </div>
  );
}
