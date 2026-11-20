import type { AppSettings } from '@contracts';
import { FolderOpen } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { NumberInput } from '../../components/ui/NumberInput';
import { Section } from '../../components/ui/Section';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { call } from '../../runtime/bridge';
import { useSettings } from '../../runtime/settings';

export function SettingsView() {
  const settings = useSettings((s) => s.settings);
  const save = useSettings((s) => s.save);

  const patch = (partial: Partial<AppSettings>) => {
    void save({ ...settings, ...partial });
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Settings</h1>
        <p className="mt-0.5 text-xs text-muted">Changes save immediately.</p>
      </header>

      <Section title="General">
        <Field label="Theme">
          <Select
            ariaLabel="Theme"
            options={[
              { value: 'system', label: 'System' },
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            value={settings.general.theme}
            onChange={(theme) =>
              patch({
                general: { ...settings.general, theme: theme as AppSettings['general']['theme'] },
              })
            }
          />
        </Field>
        <Field label="Language">
          <Select
            ariaLabel="Language"
            options={[
              { value: 'en', label: 'English' },
              { value: 'es', label: 'Español' },
            ]}
            value={settings.general.language}
            onChange={(language) =>
              patch({
                general: {
                  ...settings.general,
                  language: language as AppSettings['general']['language'],
                },
              })
            }
          />
        </Field>
      </Section>

      <Section title="Hardware">
        <Field label="Default streams" hint="Concurrent inference streams per job.">
          <NumberInput
            ariaLabel="Default streams"
            value={settings.hardware.numStreams}
            min={1}
            max={16}
            onChange={(numStreams) => patch({ hardware: { ...settings.hardware, numStreams } })}
          />
        </Field>
        <Field label="Preferred backend">
          <Select
            ariaLabel="Preferred backend"
            options={[
              { value: 'tensorrt', label: 'TensorRT' },
              { value: 'tensorrt-rtx', label: 'TensorRT-RTX' },
              { value: 'ncnn', label: 'NCNN (Vulkan)' },
              { value: 'directml', label: 'DirectML' },
            ]}
            value={settings.hardware.defaultBackend}
            onChange={(defaultBackend) =>
              patch({
                hardware: {
                  ...settings.hardware,
                  defaultBackend: defaultBackend as AppSettings['hardware']['defaultBackend'],
                },
              })
            }
          />
        </Field>
      </Section>

      <Section title="Processing defaults">
        <Field label="fp16 by default">
          <Switch
            checked={settings.processing.fp16ByDefault}
            onChange={(fp16ByDefault) =>
              patch({ processing: { ...settings.processing, fp16ByDefault } })
            }
            label="fp16 by default"
          />
        </Field>
        <Field label="Scene detection by default">
          <Switch
            checked={settings.processing.sceneDetectionByDefault}
            onChange={(sceneDetectionByDefault) =>
              patch({ processing: { ...settings.processing, sceneDetectionByDefault } })
            }
            label="Scene detection by default"
          />
        </Field>
        <Field label="Skip static frames by default">
          <Switch
            checked={settings.processing.frameSkipByDefault}
            onChange={(frameSkipByDefault) =>
              patch({ processing: { ...settings.processing, frameSkipByDefault } })
            }
            label="Skip static frames by default"
          />
        </Field>
      </Section>

      <Section title="Paths">
        <Field label="Output directory" hint="Empty → outputs land next to the input file.">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">{settings.paths.outputDir ?? 'not set'}</span>
            <Button
              size="sm"
              onClick={async () => {
                const dir = await call<string | null>({ type: 'files:pickDirectory' });
                if (dir !== null) {
                  patch({ paths: { ...settings.paths, outputDir: dir } });
                }
              }}
            >
              <FolderOpen size={13} strokeWidth={1.5} />
              Choose
            </Button>
          </div>
        </Field>
      </Section>
    </div>
  );
}
