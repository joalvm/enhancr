import type { UpscaleStep } from '@contracts';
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
  { value: 'tensorrt', label: 'TensorRT' },
  { value: 'tensorrt-rtx', label: 'TensorRT-RTX' },
  { value: 'ncnn', label: 'NCNN (Vulkan)' },
  { value: 'directml', label: 'DirectML' },
  { value: 'pytorch', label: 'PyTorch' },
];

const modelOptions = [
  { value: 'span-anime', label: 'SPAN · anime' },
  { value: 'span-photo', label: 'SPAN · photo' },
  { value: 'figsr', label: 'FiGSR' },
  { value: 'realesrgan-animevideo', label: 'RealESRGAN · anime video' },
  { value: 'realesrgan-photo', label: 'RealESRGAN · photo' },
  { value: 'shufflecugan', label: 'ShuffleCUGAN' },
  { value: 'realcugan', label: 'RealCUGAN' },
];

const scaleOptions = [
  { value: '2', label: '2×' },
  { value: '4', label: '4×' },
];

type UpscaleConfig = Omit<UpscaleStep, 'kind'>;

export function UpscaleView() {
  const [input, setInput] = useState<string | null>(null);
  const [config, setConfig] = useState<UpscaleConfig>({
    model: 'span-anime',
    backend: 'tensorrt',
    scale: 2,
    fp16: true,
    tiling: false,
    numStreams: 4,
  });

  const addToQueue = () => {
    if (input === null) return;
    const step: UpscaleStep = { kind: 'upscale', ...config };
    void createJob(input, [step]);
    setInput(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <ViewTitle />
      <Section title="Model" description="Architecture and its target content.">
        <Field label="Model">
          <Select
            ariaLabel="Upscale model"
            options={modelOptions}
            value={config.model}
            onChange={(model) => setConfig({ ...config, model: model as UpscaleConfig['model'] })}
          />
        </Field>
        <Field
          label="Backend"
          hint="TensorRT builds a GPU-specific engine on first run, then caches it."
        >
          <Select
            ariaLabel="Upscale backend"
            options={backendOptions}
            value={config.backend}
            onChange={(backend) =>
              setConfig({ ...config, backend: backend as UpscaleConfig['backend'] })
            }
          />
        </Field>
        <Field label="Scale">
          <Select
            ariaLabel="Upscale scale"
            options={scaleOptions}
            value={String(config.scale)}
            onChange={(scale) => setConfig({ ...config, scale: Number(scale) as 2 | 4 })}
          />
        </Field>
      </Section>

      <Section title="Processing">
        <Field label="fp16" hint="Half-precision inference — faster, negligible quality cost.">
          <Switch
            checked={config.fp16}
            onChange={(fp16) => setConfig({ ...config, fp16 })}
            label="fp16"
          />
        </Field>
        <Field label="Tiling" hint="Split frames into tiles for GPUs with little VRAM.">
          <Switch
            checked={config.tiling}
            onChange={(tiling) => setConfig({ ...config, tiling })}
            label="Tiling"
          />
        </Field>
        <Field label="Streams" hint="Concurrent CUDA streams — keep 1–8 on most GPUs.">
          <NumberInput
            ariaLabel="Number of streams"
            value={config.numStreams}
            min={1}
            max={16}
            onChange={(numStreams) => setConfig({ ...config, numStreams })}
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

function ViewTitle() {
  return (
    <header>
      <h1 className="text-lg font-[590] tracking-tight text-primary">Upscale</h1>
      <p className="mt-0.5 text-xs text-muted">
        Super-resolution with a cached GPU engine — no frames ever touch the disk.
      </p>
    </header>
  );
}
