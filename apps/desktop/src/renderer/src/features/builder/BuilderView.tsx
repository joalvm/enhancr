import type { JobSpec, JobStep, ModelInfo, VideoProbe } from '@contracts';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, FolderOpen, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { FileInput } from '../../components/ui/FileInput';
import { NumberInput } from '../../components/ui/NumberInput';
import { Section } from '../../components/ui/Section';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { call } from '../../runtime/bridge';
import { createJob } from '../../runtime/create-job';
import { basename, formatDuration, formatSize, mediaUrl } from '../../runtime/format';
import { useModels } from '../../runtime/models';
import { useSettings } from '../../runtime/settings';

type Output = JobSpec['output'];
type RestoreStepT = Extract<JobStep, { kind: 'restore' }>;

/** Fixed defaults per step kind — the builder only overrides what's shown. */
function interpolateStep(): JobStep {
  return {
    kind: 'interpolate',
    model: 'rife-4.10',
    backend: 'tensorrt',
    multiplier: 2,
    sceneDetection: true,
    sceneThreshold: 0.18,
    frameskip: false,
  };
}

function upscaleStep(modelId: string, scale: 2 | 4): JobStep {
  return {
    kind: 'upscale',
    model: modelId,
    backend: 'tensorrt',
    scale,
    fp16: true,
    tiling: false,
    numStreams: 4,
  };
}

function restoreStep(): JobStep {
  return {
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
  };
}

/** Shown until the backend answers `models:list` with the live catalog. */
const FALLBACK_UPSCALE: ModelInfo[] = [
  {
    id: 'realesr-animevideov3',
    name: 'RealESRGAN · anime video v3',
    architecture: 'CompactSR',
    category: 'upscale',
    license: 'BSD-3',
    description: '',
    backends: ['tensorrt'],
    recommendedFor: ['anime'],
    installed: true,
    sizeMb: null,
  },
  {
    id: 'realesrgan-animevideo-x2',
    name: 'RealESRGAN · anime video 2x',
    architecture: 'SRVGGNet',
    category: 'upscale',
    license: 'BSD-3',
    description: '',
    backends: ['tensorrt'],
    recommendedFor: ['anime', 'general'],
    installed: true,
    sizeMb: null,
  },
];

const restoreModeLabels: { key: RestoreModeKey; label: string }[] = [
  { key: 'deband', label: 'Deband' },
  { key: 'temporal', label: 'Temporal denoise' },
  { key: 'denoiseML', label: 'ML denoise' },
  { key: 'spatial', label: 'Spatial denoise' },
  { key: 'sharpen', label: 'Sharpen' },
  { key: 'grain', label: 'Grain' },
  { key: 'faces', label: 'Faces' },
];

type RestoreModeKey =
  | 'deband'
  | 'temporal'
  | 'denoiseML'
  | 'spatial'
  | 'sharpen'
  | 'grain'
  | 'faces';

const containerOptions = [
  { value: 'mkv', label: 'MKV' },
  { value: 'mp4', label: 'MP4' },
  { value: 'webm', label: 'WebM' },
];

/**
 * The production view: one video, a visual chain of steps where each step
 * hands its output to the next, then the queue. Order is the render order.
 */
export function BuilderView() {
  const [input, setInput] = useState<string | null>(null);
  const [probe, setProbe] = useState<VideoProbe | null>(null);
  const [steps, setSteps] = useState<JobStep[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [output, setOutput] = useState<Output>({
    directory: null,
    container: 'mkv',
    videoCodec: 'auto',
    quality: 18,
    hardwareEncoder: true,
    bitDepth: '8',
  });
  const catalog = useModels() ?? [];
  const upscaleModels = catalog.filter((m) => m.category === 'upscale');
  const settings = useSettings((s) => s.settings);
  const saveSettings = useSettings((s) => s.save);

  useEffect(() => {
    setProbe(null);
    if (input === null) return;
    let cancelled = false;
    void call<VideoProbe>({ type: 'media:probe', path: input })
      .then((data) => {
        if (!cancelled) setProbe(data);
      })
      .catch(() => undefined); // backend offline — the player still streams
    return () => {
      cancelled = true;
    };
  }, [input]);

  const add = (step: JobStep) => {
    setSteps((prev) => [...prev, step]);
    setExpanded(steps.length);
  };
  const move = (index: number, delta: -1 | 1) => {
    const next = index + delta;
    if (next < 0 || next >= steps.length) return;
    setSteps((prev) => {
      const a = prev[index];
      const b = prev[next];
      if (a === undefined || b === undefined) return prev;
      return prev.map((s, i) => (i === index ? b : i === next ? a : s));
    });
    setExpanded(null);
  };
  const remove = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index));
    setExpanded(null);
  };
  const patchStep = (index: number, values: Partial<JobStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? ({ ...s, ...values } as JobStep) : s)));
  };

  const submit = () => {
    if (input === null || steps.length === 0) return;
    void createJob(input, steps, output);
    setInput(null);
    setSteps([]);
    setExpanded(null);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">New job</h1>
        <p className="mt-0.5 text-xs text-muted">
          Load a video, build the chain — every step hands its output to the next, in order.
        </p>
      </header>

      <Section title="Source">
        {input !== null && (
          <div className="mb-3 flex flex-col gap-2.5">
            {/* biome-ignore lint/a11y/useMediaCaption: preview of the user's own
                source video — no caption track exists to attach */}
            <video
              src={mediaUrl(input)}
              controls
              preload="metadata"
              className="max-h-[320px] w-full rounded-lg border border-hairline bg-black"
            />
            <SourceMeta probe={probe} name={basename(input)} />
          </div>
        )}
        <FileInput value={input} onPick={setInput} ariaLabel="Pick input video" />
      </Section>

      <Section
        title="Chain"
        description={
          steps.length === 0
            ? 'No steps yet — add one from the palette below.'
            : `${steps.length} step${steps.length === 1 ? '' : 's'} · rendered top to bottom`
        }
      >
        <ol className="flex flex-col">
          {steps.map((step, i) => (
            <li key={String(i)} className="flex flex-col">
              {i > 0 && (
                <div className="ml-[27px] flex h-3 items-center">
                  <span className="h-3 w-px bg-hairline" />
                </div>
              )}
              <StepCard
                index={i}
                total={steps.length}
                step={step}
                models={upscaleModels}
                expanded={expanded === i}
                onToggle={() => setExpanded(expanded === i ? null : i)}
                onMove={(delta) => move(i, delta)}
                onRemove={() => remove(i)}
                onPatch={(values) => patchStep(i, values)}
              />
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Add a step">
        <div className="flex flex-col gap-3">
          <PaletteRow label="Interpolate">
            <Chip onClick={() => add(interpolateStep())}>RIFE · frame interpolation</Chip>
          </PaletteRow>
          <PaletteRow label="Upscale">
            {(upscaleModels.length > 0 ? upscaleModels : FALLBACK_UPSCALE).map((m) => (
              <Chip key={m.id} onClick={() => add(upscaleStep(m.id, 2))}>
                {m.name}
              </Chip>
            ))}
          </PaletteRow>
          <PaletteRow label="Restore">
            <Chip onClick={() => add(restoreStep())}>Denoise · restore chain</Chip>
          </PaletteRow>
        </div>
      </Section>

      <Section title="Output">
        <Field label="Folder" hint="Finished renders land here">
          <div className="flex items-center gap-2">
            <span
              title={settings.paths.outputDir ?? undefined}
              className="tabular min-w-0 flex-1 truncate rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-xs text-secondary"
            >
              {settings.paths.outputDir ?? 'Default (Documents\\Outputs)'}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void call<string | null>({ type: 'files:pickDirectory' })
                  .then((dir) => {
                    if (dir !== null) {
                      void saveSettings({
                        ...settings,
                        paths: { ...settings.paths, outputDir: dir },
                      });
                    }
                  })
                  .catch(() => undefined);
              }}
            >
              <FolderOpen size={13} strokeWidth={1.5} />
              Change
            </Button>
          </div>
        </Field>
        <Field label="Container">
          <Select
            ariaLabel="Output container"
            options={containerOptions}
            value={output.container}
            onChange={(v) => setOutput((o) => ({ ...o, container: v as Output['container'] }))}
          />
        </Field>
        <Field label="Quality (CRF)" hint="Lower = better quality, larger files">
          <NumberInput
            ariaLabel="Output quality"
            value={output.quality}
            min={1}
            max={51}
            onChange={(v) => setOutput((o) => ({ ...o, quality: v }))}
          />
        </Field>
        <Field label="Hardware encoder">
          <Switch
            checked={output.hardwareEncoder}
            onChange={(v) => setOutput((o) => ({ ...o, hardwareEncoder: v }))}
            label="Use hardware encoder"
          />
        </Field>
      </Section>

      <div className="flex justify-end">
        <Button variant="primary" disabled={input === null || steps.length === 0} onClick={submit}>
          Add to queue
        </Button>
      </div>
    </div>
  );
}

function summary(step: JobStep): string {
  if (step.kind === 'interpolate') {
    return `Interpolate · RIFE ${step.multiplier}x${step.sceneDetection ? ' · scene cut' : ''}`;
  }
  if (step.kind === 'upscale') {
    return `Upscale · ${step.model} · ${step.scale}x`;
  }
  const active = restoreModeLabels.filter((m) => step[m.key]?.enabled).map((m) => m.label);
  return `Restore · ${active.length === 0 ? 'nothing enabled' : active.join(' + ')}`;
}

function StepCard({
  index,
  total,
  step,
  models,
  expanded,
  onToggle,
  onMove,
  onRemove,
  onPatch,
}: {
  index: number;
  total: number;
  step: JobStep;
  models: ModelInfo[];
  expanded: boolean;
  onToggle: () => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onPatch: (values: Partial<JobStep>) => void;
}) {
  return (
    <div className="rounded-lg border border-hairline bg-surface">
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="tabular w-6 text-center text-xs font-[510] text-faint">
          {String(index + 1).padStart(2, '0')}
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="min-w-0 flex-1 truncate text-left text-xs text-primary"
        >
          {summary(step)}
        </button>
        <div className="flex items-center gap-0.5">
          <IconButton
            label={`Move step ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp size={12} strokeWidth={1.5} />
          </IconButton>
          <IconButton
            label={`Move step ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown size={12} strokeWidth={1.5} />
          </IconButton>
          <IconButton label={`Remove step ${index + 1}`} onClick={onRemove}>
            <X size={12} strokeWidth={1.5} />
          </IconButton>
          <IconButton
            label={expanded ? `Collapse step ${index + 1}` : `Configure step ${index + 1}`}
            onClick={onToggle}
          >
            {expanded ? (
              <ChevronUp size={12} strokeWidth={1.5} />
            ) : (
              <ChevronDown size={12} strokeWidth={1.5} />
            )}
          </IconButton>
        </div>
      </div>
      {expanded && (
        <div className="hairline-t flex flex-col gap-3 px-3 py-3">
          <StepEditor step={step} models={models} onPatch={onPatch} />
        </div>
      )}
    </div>
  );
}

type PatchFn = (values: Partial<JobStep>) => void;

function StepEditor({
  step,
  models,
  onPatch,
}: {
  step: JobStep;
  models: ModelInfo[];
  onPatch: PatchFn;
}) {
  if (step.kind === 'upscale') {
    const options = (models.length > 0 ? models : FALLBACK_UPSCALE).map((m) => ({
      value: m.id,
      label: m.name,
    }));
    return (
      <>
        <Field label="Model">
          <Select
            ariaLabel="Upscale model"
            options={options}
            value={step.model}
            onChange={(m) => onPatch({ model: m })}
          />
        </Field>
        <Field label="Scale">
          <Select
            ariaLabel="Upscale scale"
            options={[
              { value: '2', label: '2x' },
              { value: '4', label: '4x' },
            ]}
            value={String(step.scale)}
            onChange={(v) => onPatch({ scale: Number(v) as 2 | 4 })}
          />
        </Field>
        <Field label="Tiling" hint="For videos larger than the engine profile">
          <Switch
            checked={step.tiling}
            onChange={(v) => onPatch({ tiling: v })}
            label="Enable tiling"
          />
        </Field>
      </>
    );
  }

  if (step.kind === 'interpolate') {
    return (
      <>
        <Field label="Multiplier">
          <Select
            ariaLabel="Interpolation multiplier"
            options={[
              { value: '2', label: '2x' },
              { value: '3', label: '3x' },
              { value: '4', label: '4x' },
            ]}
            value={String(step.multiplier)}
            onChange={(v) => onPatch({ multiplier: Number(v) as 2 | 3 | 4 })}
          />
        </Field>
        <Field label="Scene detection" hint="Skip interpolation across cuts">
          <Switch
            checked={step.sceneDetection}
            onChange={(v) => onPatch({ sceneDetection: v })}
            label="Enable scene detection"
          />
        </Field>
        {step.sceneDetection && (
          <Field label="Scene threshold" hint="0.05–1 — lower is more sensitive">
            <NumberInput
              ariaLabel="Scene threshold"
              value={step.sceneThreshold}
              min={0.05}
              max={1}
              onChange={(v) => onPatch({ sceneThreshold: v })}
            />
          </Field>
        )}
      </>
    );
  }

  return <RestoreEditor step={step} onPatch={onPatch} />;
}

function RestoreEditor({ step, onPatch }: { step: RestoreStepT; onPatch: PatchFn }) {
  const mode = <K extends RestoreModeKey>(key: K, values: Partial<RestoreStepT[K]>): void => {
    onPatch({ [key]: { ...step[key], ...values } } as unknown as Partial<JobStep>);
  };

  return (
    <>
      <Field label="ML denoiser" hint="Used when ML denoise is on">
        <Select
          ariaLabel="ML denoiser model"
          options={[
            { value: 'dpir', label: 'DPIR · color' },
            { value: 'drunet_gray', label: 'DPIR · grayscale' },
          ]}
          value={step.model ?? 'dpir'}
          onChange={(m) => onPatch({ model: m })}
        />
      </Field>
      {restoreModeLabels.map(({ key, label }) => {
        const cfg = step[key] as { enabled?: boolean } | undefined;
        const on = cfg?.enabled === true;
        return (
          <div key={key} className="hairline-b pb-3 last:border-b-0 last:pb-0">
            <div className="flex items-center gap-2">
              <Switch
                checked={on}
                onChange={(v) => mode(key, { enabled: v })}
                label={`Enable ${label.toLowerCase()}`}
              />
              <span className="text-xs text-primary">{label}</span>
            </div>
            {on && (
              <div className="mt-2 pl-6">
                {key === 'deband' && (
                  <NumberInput
                    ariaLabel="Deband range"
                    min={1}
                    max={255}
                    value={step.deband.range}
                    onChange={(v) => mode('deband', { range: v })}
                  />
                )}
                {key === 'temporal' && (
                  <NumberInput
                    ariaLabel="Motion threshold"
                    min={16}
                    max={2048}
                    value={step.temporal.thsad}
                    onChange={(v) => mode('temporal', { thsad: v })}
                  />
                )}
                {key === 'denoiseML' && (
                  <NumberInput
                    ariaLabel="Noise sigma"
                    min={1}
                    max={100}
                    value={step.denoiseML.sigma}
                    onChange={(v) => mode('denoiseML', { sigma: v })}
                  />
                )}
                {key === 'spatial' && (
                  <NumberInput
                    ariaLabel="Spatial sigma"
                    min={0.1}
                    max={10}
                    value={step.spatial.sigma}
                    onChange={(v) => mode('spatial', { sigma: v })}
                  />
                )}
                {key === 'sharpen' && (
                  <NumberInput
                    ariaLabel="Sharpen strength"
                    min={0}
                    max={1}
                    value={step.sharpen.strength}
                    onChange={(v) => mode('sharpen', { strength: v })}
                  />
                )}
                {key === 'grain' && (
                  <NumberInput
                    ariaLabel="Grain strength"
                    min={0}
                    max={20}
                    value={step.grain.strength}
                    onChange={(v) => mode('grain', { strength: v })}
                  />
                )}
                {key === 'faces' && (
                  <div className="flex gap-2">
                    <NumberInput
                      ariaLabel="Face fidelity"
                      min={0}
                      max={1}
                      value={step.faces.fidelity}
                      onChange={(v) => mode('faces', { fidelity: v })}
                    />
                    <NumberInput
                      ariaLabel="Max faces"
                      min={1}
                      max={8}
                      value={step.faces.maxFaces}
                      onChange={(v) => mode('faces', { maxFaces: v })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-surface-hover hover:text-primary disabled:pointer-events-none disabled:text-faint"
    >
      {children}
    </button>
  );
}

function PaletteRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-20 shrink-0 pt-1.5 text-2xs font-[510] tracking-wide text-faint uppercase">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-xs text-muted hover:border-hairline-strong hover:text-primary"
    >
      <Plus size={12} strokeWidth={1.5} className="text-faint" />
      {children}
    </button>
  );
}

/** One quiet line of real source stats — answers "what am I about to process". */
function SourceMeta({ probe, name }: { probe: VideoProbe | null; name: string }) {
  if (probe === null) return null; // backend offline or still probing
  const frames =
    probe.fps !== null && probe.durationSeconds !== null
      ? Math.round(probe.durationSeconds * probe.fps)
      : null;
  const stats = [
    `${probe.width}×${probe.height}`,
    probe.fps !== null ? `${probe.fps.toFixed(3).replace(/\.?0+$/, '')} fps` : null,
    formatDuration(probe.durationSeconds),
    probe.codec,
    formatSize(probe.sizeBytes),
    frames !== null ? `≈ ${frames.toLocaleString()} frames` : null,
  ].filter((value): value is string => value !== null);

  return (
    <p className="truncate text-2xs text-muted" title={name}>
      <span className="text-secondary">{name}</span>
      {stats.map((value) => (
        <span key={value}>
          <span className="px-1.5 text-faint">·</span>
          <span className="tabular">{value}</span>
        </span>
      ))}
    </p>
  );
}
