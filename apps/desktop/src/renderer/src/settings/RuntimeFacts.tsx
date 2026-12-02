import type { GpuInfo } from '@contracts';
import { useStore } from 'zustand';
import { msg } from '../app/messages';
import { send } from '../bridge/bridge';
import { Button } from '../components/ui/Button';
import { cn } from '../components/ui/cn';
import { selectGpu, selectSystemInfo, systemStore } from '../shell/system-store';

type RuntimeRow = {
  label: string;
  value: string | null;
};

const LABEL = 'w-44 shrink-0 truncate text-xs text-muted';

/** What the app found on this machine: the graphics card, the tools it runs, and where the models are. */
export function RuntimeFacts() {
  const info = useStore(systemStore, selectSystemInfo);
  const gpu = useStore(systemStore, selectGpu);

  const rows: RuntimeRow[] = [
    { label: msg.settings.gpu, value: gpu === undefined ? null : gpuLine(gpu) },
    { label: msg.settings.runtimePython, value: info?.pythonEnvPath ?? null },
    { label: msg.settings.runtimeVspipe, value: info?.vsPipePath ?? null },
    { label: msg.settings.runtimeFfmpeg, value: info?.ffmpegPath ?? null },
    { label: msg.settings.runtimeModels, value: info?.modelsDir ?? null },
  ];

  return (
    <div data-part="runtime-facts" className="flex flex-col gap-1">
      {rows.map((row) => (
        <div key={row.label} className="flex min-h-control-sm items-center gap-3">
          <span className={LABEL}>{row.label}</span>
          <span
            title={row.value ?? undefined}
            className={cn(
              'min-w-0 flex-1 truncate text-xs select-text',
              row.value === null ? 'text-danger' : 'text-secondary',
            )}
          >
            {row.value ?? msg.settings.notFound}
          </span>
        </div>
      ))}
      <div className="mt-1 self-start">
        <Button
          variant="ghost"
          onClick={() => send({ type: 'shell:openFolder', folder: 'models' })}
        >
          {msg.settings.openModels}
        </Button>
      </div>
    </div>
  );
}

function gpuLine(gpu: GpuInfo): string {
  const memory = gpu.vramMb === null ? '' : ` · ${String(Math.round(gpu.vramMb / 1024))} GB`;

  return gpu.name + memory;
}
