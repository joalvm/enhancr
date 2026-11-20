import type { ModelInfo } from '@contracts';
import { Badge } from '../../components/ui/Badge';
import { useModels } from '../../runtime/models';

/** Shown until the backend answers `models:list` with the live catalog. */
const fallbackCatalog: ModelInfo[] = [
  {
    id: 'realesrgan-animevideo-x2',
    name: 'RealESRGAN · anime video 2x',
    architecture: 'SRVGGNet',
    category: 'upscale',
    license: 'BSD-3',
    description: 'The classic anime video model — small, proven, still solid.',
    backends: ['tensorrt', 'directml', 'ncnn'],
    recommendedFor: ['anime', 'general'],
    installed: true,
    sizeMb: null,
  },
  {
    id: 'realesrgan-animevideo-x4',
    name: 'RealESRGAN · anime video 4x',
    architecture: 'SRVGGNet',
    category: 'upscale',
    license: 'BSD-3',
    description: '4x variant of the classic anime video model.',
    backends: ['tensorrt', 'directml', 'ncnn'],
    recommendedFor: ['anime'],
    installed: true,
    sizeMb: null,
  },
  {
    id: 'rife-4.10',
    name: 'RIFE 4.10',
    architecture: 'IFNet',
    category: 'interpolate',
    license: 'MIT',
    description: 'Practical-RIFE frame interpolation — fast, general purpose.',
    backends: ['tensorrt', 'directml', 'ncnn'],
    recommendedFor: ['general', 'anime'],
    installed: true,
    sizeMb: null,
  },
  {
    id: 'span-anime',
    name: 'SPAN · anime',
    architecture: 'SPAN',
    category: 'upscale',
    license: 'MIT',
    description: 'Super pixel attention — best quality per speed ratio for anime footage.',
    backends: ['tensorrt', 'directml', 'ncnn'],
    recommendedFor: ['anime'],
    installed: false,
    sizeMb: null,
  },
];

export function ModelsView() {
  const models = useModels() ?? fallbackCatalog;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Models</h1>
        <p className="mt-0.5 text-xs text-muted">
          Drop any .onnx into the runtime models folder and it appears here — engines compile per
          GPU on first use.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3">
        {models.map((model) => (
          <ModelCard key={model.id} model={model} />
        ))}
      </div>
    </div>
  );
}

function ModelCard({ model }: { model: ModelInfo }) {
  return (
    <article className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-[510] text-primary">{model.name}</h2>
        <Badge tone={model.installed ? 'accent' : 'neutral'}>
          {model.installed
            ? model.sizeMb === null
              ? 'installed'
              : `${Math.round(model.sizeMb)} MB`
            : 'missing'}
        </Badge>
      </div>
      <p className="text-xs leading-relaxed text-secondary">{model.description}</p>
      <div className="mt-auto flex items-center justify-between pt-1">
        <span className="text-2xs text-faint">
          {model.architecture} · {model.license}
        </span>
        <span className="flex gap-1">
          <Badge tone="neutral">{model.category}</Badge>
          {model.recommendedFor.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
        </span>
      </div>
    </article>
  );
}
