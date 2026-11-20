import type { RestoreStep } from '@contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FileInput } from '../../components/ui/FileInput';
import { Section } from '../../components/ui/Section';
import { Select } from '../../components/ui/Select';
import { createJob } from '../../runtime/create-job';

const modelOptions = [
  { value: 'dpir', label: 'DPIR' },
  { value: 'scunet', label: 'SCUNet' },
];

const taskOptions = [
  { value: 'denoise', label: 'Denoise' },
  { value: 'deblur', label: 'Deblur' },
];

const backendOptions = [
  { value: 'tensorrt', label: 'TensorRT' },
  { value: 'directml', label: 'DirectML' },
];

type RestoreConfig = Omit<RestoreStep, 'kind'>;

export function RestoreView() {
  const [input, setInput] = useState<string | null>(null);
  const [config, setConfig] = useState<RestoreConfig>({
    model: 'dpir',
    backend: 'tensorrt',
    task: 'denoise',
  });

  const addToQueue = () => {
    if (input === null) return;
    const step: RestoreStep = { kind: 'restore', ...config };
    void createJob(input, [step]);
    setInput(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Restore</h1>
        <p className="mt-0.5 text-xs text-muted">
          Denoise and deblur before upscaling — a cleaner input always upscales better.
        </p>
      </header>

      <Section title="Model">
        <Field label="Model">
          <Select
            ariaLabel="Restore model"
            options={modelOptions}
            value={config.model}
            onChange={(model) => setConfig({ ...config, model: model as RestoreConfig['model'] })}
          />
        </Field>
        <Field label="Task">
          <Select
            ariaLabel="Restore task"
            options={taskOptions}
            value={config.task}
            onChange={(task) => setConfig({ ...config, task: task as RestoreConfig['task'] })}
          />
        </Field>
        <Field label="Backend">
          <Select
            ariaLabel="Restore backend"
            options={backendOptions}
            value={config.backend}
            onChange={(backend) =>
              setConfig({ ...config, backend: backend as RestoreConfig['backend'] })
            }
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
