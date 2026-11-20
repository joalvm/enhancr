import type { ModelInfo } from '@contracts';
import { Badge } from '../../components/ui/Badge';

const fallbackCatalog: ModelInfo[] = [
  {
    id: 'span-anime',
    name: 'SPAN · anime',
    architecture: 'SPAN',
    category: 'upscale',
    license: 'MIT',
    description: 'Super pixel attention — best quality per speed ratio for anime footage.',
    backends: ['tensorrt', 'tensorrt-rtx', 'ncnn', 'directml'],
    recommendedFor: ['anime'],
    installed: false,
    sizeMb: null,
  },
  {
    id: 'span-photo',
    name: 'SPAN · photo',
    architecture: 'SPAN',
    category: 'upscale',
    license: 'MIT',
    description: 'Photo-real content: web video, screen recordings, camera footage.',
    backends: ['tensorrt', 'tensorrt-rtx', 'ncnn', 'directml'],
    recommendedFor: ['photo', 'general'],
    installed: false,
    sizeMb: null,
  },
  {
    id: 'figsr',
    name: 'FiGSR',
    architecture: 'Fourier Inception Gated',
    category: 'upscale',
    license: 'MIT',
    description: 'Frequency-domain SISR from the original enhancr author — 4.4M params, fast.',
    backends: ['tensorrt', 'ncnn'],
    recommendedFor: ['general'],
    installed: false,
    sizeMb: null,
  },
  {
    id: 'realesrgan-animevideo',
    name: 'RealESRGAN · anime video',
    architecture: 'SRVGGNet',
    category: 'upscale',
    license: 'BSD-3',
    description: 'The classic anime video model — small, proven, still solid.',
    backends: ['tensorrt', 'ncnn', 'directml'],
    recommendedFor: ['anime', 'general'],
    installed: false,
    sizeMb: null,
  },
  {
    id: 'rife-4.26',
    name: 'RIFE 4.26',
    architecture: 'IFNet',
    category: 'interpolate',
    license: 'MIT',
    description: 'Latest Practical-RIFE release with improved anime handling.',
    backends: ['tensorrt', 'ncnn', 'directml', 'pytorch'],
    recommendedFor: ['general', 'anime'],
    installed: false,
    sizeMb: null,
  },
  {
    id: 'gmfss-fortuna',
    name: 'GMFSS Fortuna',
    architecture: 'GMFlow + Fusion',
    category: 'interpolate',
    license: 'MIT',
    description: 'Dedicated anime interpolation — unmatched on 2D content.',
    backends: ['tensorrt', 'pytorch'],
    recommendedFor: ['anime'],
    installed: false,
    sizeMb: null,
  },
];

export function ModelsView() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <header>
        <h1 className="text-lg font-[590] tracking-tight text-primary">Models</h1>
        <p className="mt-0.5 text-xs text-muted">
          Every model ships as ONNX and compiles to a per-GPU engine on first use.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3">
        {fallbackCatalog.map((model) => (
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
        <Badge tone={model.category === 'upscale' ? 'accent' : 'neutral'}>{model.category}</Badge>
      </div>
      <p className="text-xs leading-relaxed text-secondary">{model.description}</p>
      <div className="mt-auto flex items-center justify-between pt-1">
        <span className="text-2xs text-faint">
          {model.architecture} · {model.license}
        </span>
        <span className="flex gap-1">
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
