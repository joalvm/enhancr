import type { InterpolateStep } from '@contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FileInput } from '../../components/ui/FileInput';
import { NumberInput } from '../../components/ui/NumberInput';
import { Section } from '../../components/ui/Section';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { createJob } from '../../runtime/create-job';

const backendOptions = [
  { value: 'directml', label: 'DirectML' },
  { value: 'tensorrt', label: 'TensorRT' },
  { value: 'ncnn', label: 'NCNN (Vulkan)' },
  { value: 'pytorch', label: 'PyTorch' },
];

const modelOptions = [
  { value: 'rife-4.10', label: 'RIFE 4.10' },
  { value: 'rife-4.9', label: 'RIFE 4.9' },
];

const multiplierOptions = [
  { value: '2', label: '2× fps' },
  { value: '3', label: '3× fps' },
  { value: '4', label: '4× fps' },
];

type InterpolateConfig = Omit<InterpolateStep, 'kind'>;

export function InterpolateView() {
  const [input, setInput] = useState<string | null>(null);
  const [config, setConfig] = useState<InterpolateConfig>({
    model: 'rife-4.10',
    backend: 'directml',
    multiplier: 2,
    sceneDetection: false,
    sceneThreshold: 0.18,
    frameskip: false,
  });

  const addToQueue = () => {
    if (input === null) return;
    const step: InterpolateStep = { kind: 'interpolate', ...config };
    void createJob(input, [step]);
    setInput(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Interpolate</h1>
        <p className="mt-0.5 text-xs text-muted">
          AI frame interpolation — scene cuts are skipped to avoid artifacts.
        </p>
      </header>

      <Section
        title="Model"
        description="GMFSS variants are anime-specialized; RIFE generalizes best."
      >
        <Field label="Model">
          <Select
            ariaLabel="Interpolation model"
            options={modelOptions}
            value={config.model}
            onChange={(model) =>
              setConfig({ ...config, model: model as InterpolateConfig['model'] })
            }
          />
        </Field>
        <Field label="Backend">
          <Select
            ariaLabel="Interpolation backend"
            options={backendOptions}
            value={config.backend}
            onChange={(backend) =>
              setConfig({ ...config, backend: backend as InterpolateConfig['backend'] })
            }
          />
        </Field>
        <Field label="Multiplier">
          <Select
            ariaLabel="Frame multiplier"
            options={multiplierOptions}
            value={String(config.multiplier)}
            onChange={(multiplier) =>
              setConfig({ ...config, multiplier: Number(multiplier) as 2 | 3 | 4 })
            }
          />
        </Field>
      </Section>

      <Section title="Processing">
        <Field label="Scene detection" hint="Do not interpolate across scene cuts.">
          <Switch
            checked={config.sceneDetection}
            onChange={(sceneDetection) => setConfig({ ...config, sceneDetection })}
            label="Scene detection"
          />
        </Field>
        <Field label="Sensitivity threshold" hint="Lower = more sensitive. Default 0.18.">
          <NumberInput
            ariaLabel="Scene threshold"
            value={config.sceneThreshold}
            min={0.05}
            max={1}
            onChange={(sceneThreshold) => setConfig({ ...config, sceneThreshold })}
          />
        </Field>
        <Field label="Skip static frames" hint="Near-duplicate frames reuse the previous result.">
          <Switch
            checked={config.frameskip}
            onChange={(frameskip) => setConfig({ ...config, frameskip })}
            label="Skip static frames"
          />
        </Field>
      </Section>

      <Section title="Source">
        <Field label="Input video">
          <FileInput value={input} onPick={setInput} ariaLabel="Pick input video" />
        </Field>
        <div className="flex justify-end pt-1">
          <Button variant="primary" disabled={input === null} onClick={addToQueue}>
            Add to queue
          </Button>
        </div>
      </Section>
    </div>
  );
}
