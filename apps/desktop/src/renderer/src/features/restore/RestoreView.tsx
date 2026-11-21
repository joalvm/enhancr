import type { RestoreStep } from '@contracts';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FileInput } from '../../components/ui/FileInput';
import { NumberInput } from '../../components/ui/NumberInput';
import { Section } from '../../components/ui/Section';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { createJob } from '../../runtime/create-job';

const modelOptions = [
  { value: 'dpir', label: 'DPIR · color' },
  { value: 'drunet_gray', label: 'DPIR · grayscale' },
];

const backendOptions = [
  { value: 'tensorrt', label: 'TensorRT' },
  { value: 'directml', label: 'DirectML' },
];

const streamOptions = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '4', label: '4' },
  { value: '8', label: '8' },
];

const blockOptions = [
  { value: '8', label: '8 px' },
  { value: '16', label: '16 px' },
  { value: '32', label: '32 px' },
];

type ModeName = 'deband' | 'temporal' | 'denoiseML' | 'spatial' | 'sharpen' | 'grain' | 'faces';

/**
 * Each restore mode is a section: enable switch, then its own tuned
 * parameters. The backend composes enabled modes in a fixed, format-aware
 * chain — deband → temporal → ML denoise → spatial → sharpen → grain.
 */
export function RestoreView() {
  const [input, setInput] = useState<string | null>(null);
  const [cfg, setCfg] = useState<RestoreStep>({
    kind: 'restore',
    model: 'dpir',
    backend: 'tensorrt',
    numStreams: 4,
    deband: { enabled: false, range: 15, y: 64, cb: 64, cr: 64 },
    temporal: { enabled: false, thsad: 400, blockSize: 16 },
    denoiseML: { enabled: true, sigma: 15 },
    spatial: { enabled: false, sigma: 2, blockSize: 16 },
    sharpen: { enabled: false, strength: 0.4 },
    grain: { enabled: false, strength: 4, seed: 1 },
    faces: { enabled: false, fidelity: 0.5, maxFaces: 4 },
  });

  const patch = <N extends ModeName>(name: N, values: Partial<RestoreStep[N]>) => {
    setCfg((prev) => ({ ...prev, [name]: { ...prev[name], ...values } }));
  };
  const top = (values: Partial<Omit<RestoreStep, 'kind'>>) => {
    setCfg((prev) => ({ ...prev, ...values }));
  };
  const blockOption = (value: string) => Number(value) as 8 | 16 | 32;

  const addToQueue = () => {
    if (input === null) return;
    void createJob(input, [cfg]);
    setInput(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Restore</h1>
        <p className="mt-0.5 text-xs text-muted">
          Real restoration, not filters: each mode tunes and runs in a fixed chain — deband →
          temporal → ML denoise → spatial → sharpen → grain → faces.
        </p>
      </header>

      <Section
        title="Deband"
        description="Banded gradients (dark skies, flat walls) — neo-f3kdb on 16-bit YUV."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.deband.enabled}
            onChange={(v) => patch('deband', { enabled: v })}
            label="Enable deband"
          />
        </Field>
        {cfg.deband.enabled && (
          <>
            <Field label="Detection range" hint="Pixels around each sample compared for banding">
              <NumberInput
                ariaLabel="Deband range"
                value={cfg.deband.range}
                min={1}
                max={255}
                onChange={(v) => patch('deband', { range: v })}
              />
            </Field>
            <Field
              label="Thresholds Y / Cb / Cr"
              hint="8-bit scale — lower keeps more detail, higher cleans stronger"
            >
              <div className="flex gap-2">
                <NumberInput
                  ariaLabel="Deband luma threshold"
                  value={cfg.deband.y}
                  min={0}
                  max={255}
                  onChange={(v) => patch('deband', { y: v })}
                />
                <NumberInput
                  ariaLabel="Deband blue threshold"
                  value={cfg.deband.cb}
                  min={0}
                  max={255}
                  onChange={(v) => patch('deband', { cb: v })}
                />
                <NumberInput
                  ariaLabel="Deband red threshold"
                  value={cfg.deband.cr}
                  min={0}
                  max={255}
                  onChange={(v) => patch('deband', { cr: v })}
                />
              </div>
            </Field>
          </>
        )}
      </Section>

      <Section
        title="Temporal denoise"
        description="Motion-compensated (neo-mv): averages along real motion vectors, not across scene cuts."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.temporal.enabled}
            onChange={(v) => patch('temporal', { enabled: v })}
            label="Enable temporal denoise"
          />
        </Field>
        {cfg.temporal.enabled && (
          <>
            <Field
              label="Motion threshold (thsad)"
              hint="Higher = stronger smoothing, risks smearing fast motion"
            >
              <NumberInput
                ariaLabel="Temporal thsad"
                value={cfg.temporal.thsad}
                min={16}
                max={2048}
                onChange={(v) => patch('temporal', { thsad: v })}
              />
            </Field>
            <Field label="Block size">
              <Select
                ariaLabel="Temporal block size"
                options={blockOptions}
                value={String(cfg.temporal.blockSize)}
                onChange={(v) => patch('temporal', { blockSize: blockOption(v) })}
              />
            </Field>
          </>
        )}
      </Section>

      <Section
        title="ML denoise"
        description="Blind neural denoise (DPIR/DRUNet) — structure-aware, keeps edges and faces. Runs on a compiled engine."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.denoiseML.enabled}
            onChange={(v) => patch('denoiseML', { enabled: v })}
            label="Enable ML denoise"
          />
        </Field>
        {cfg.denoiseML.enabled && (
          <>
            <Field
              label="Noise level (sigma)"
              hint="0-255 scale — set near the actual noise of the source"
            >
              <NumberInput
                ariaLabel="ML denoise sigma"
                value={cfg.denoiseML.sigma}
                min={1}
                max={100}
                onChange={(v) => patch('denoiseML', { sigma: v })}
              />
            </Field>
            <Field label="Model">
              <Select
                ariaLabel="ML denoise model"
                options={modelOptions}
                value={cfg.model ?? 'dpir'}
                onChange={(m) => top({ model: m })}
              />
            </Field>
            <Field label="Backend">
              <Select
                ariaLabel="ML denoise backend"
                options={backendOptions}
                value={cfg.backend}
                onChange={(b) => top({ backend: b as RestoreStep['backend'] })}
              />
            </Field>
            <Field label="GPU streams">
              <Select
                ariaLabel="ML denoise streams"
                options={streamOptions}
                value={String(cfg.numStreams)}
                onChange={(v) => top({ numStreams: Number(v) })}
              />
            </Field>
          </>
        )}
      </Section>

      <Section
        title="Spatial denoise"
        description="FFT-domain (neo-fft3d) — cleans leftover grain and noise in flat areas."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.spatial.enabled}
            onChange={(v) => patch('spatial', { enabled: v })}
            label="Enable spatial denoise"
          />
        </Field>
        {cfg.spatial.enabled && (
          <>
            <Field label="Sigma" hint="0.1-10 — high values soften fine texture">
              <NumberInput
                ariaLabel="Spatial sigma"
                value={cfg.spatial.sigma}
                min={0.1}
                max={10}
                onChange={(v) => patch('spatial', { sigma: v })}
              />
            </Field>
            <Field label="FFT block size">
              <Select
                ariaLabel="Spatial block size"
                options={blockOptions}
                value={String(cfg.spatial.blockSize)}
                onChange={(v) => patch('spatial', { blockSize: blockOption(v) })}
              />
            </Field>
          </>
        )}
      </Section>

      <Section
        title="Sharpen"
        description="Contrast-adaptive (AMD CAS) — sharpens edges without unsharp halos."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.sharpen.enabled}
            onChange={(v) => patch('sharpen', { enabled: v })}
            label="Enable sharpen"
          />
        </Field>
        {cfg.sharpen.enabled && (
          <Field label="Strength" hint="0-1 — beyond ~0.8 it starts ringing">
            <NumberInput
              ariaLabel="Sharpen strength"
              value={cfg.sharpen.strength}
              min={0}
              max={1}
              onChange={(v) => patch('sharpen', { strength: v })}
            />
          </Field>
        )}
      </Section>

      <Section
        title="Grain"
        description="Re-introduces film grain after denoising — 8-bit-style strength."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.grain.enabled}
            onChange={(v) => patch('grain', { enabled: v })}
            label="Enable grain"
          />
        </Field>
        {cfg.grain.enabled && (
          <>
            <Field label="Strength" hint="0-20 — matches what the denoiser removed">
              <NumberInput
                ariaLabel="Grain strength"
                value={cfg.grain.strength}
                min={0}
                max={20}
                onChange={(v) => patch('grain', { strength: v })}
              />
            </Field>
            <Field label="Seed" hint="Fixed seed = repeatable grain across renders">
              <NumberInput
                ariaLabel="Grain seed"
                value={cfg.grain.seed}
                min={0}
                max={999999}
                onChange={(v) => patch('grain', { seed: v })}
              />
            </Field>
          </>
        )}
      </Section>

      <Section
        title="Faces"
        description="Detects every face (YuNet) and restores each with CodeFormer, pasted back with a feathered elliptical mask. Real face restoration — texture, eyes, teeth."
      >
        <Field label="Enabled">
          <Switch
            checked={cfg.faces.enabled}
            onChange={(v) => patch('faces', { enabled: v })}
            label="Enable face restoration"
          />
        </Field>
        {cfg.faces.enabled && (
          <>
            <Field
              label="Fidelity"
              hint="0-1: lower restores harder (may invent detail), higher preserves identity"
            >
              <NumberInput
                ariaLabel="Face fidelity"
                value={cfg.faces.fidelity}
                min={0}
                max={1}
                onChange={(v) => patch('faces', { fidelity: v })}
              />
            </Field>
            <Field label="Max faces" hint="Fixed GPU slots — faces beyond this stay untouched">
              <NumberInput
                ariaLabel="Max faces per frame"
                value={cfg.faces.maxFaces}
                min={1}
                max={8}
                onChange={(v) => patch('faces', { maxFaces: v })}
              />
            </Field>
          </>
        )}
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
