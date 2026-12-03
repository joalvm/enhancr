import type { GpuInfo } from '@contracts';
import { formatGigabytes, type Locale, useMessages } from '@i18n';
import { Button, cn } from '@ui';
import { useStore } from 'zustand';
import { send } from '../../bridge/bridge';
import { selectGpu, selectSystemInfo, systemStore } from '../../shell/system-store';

type RuntimeRow = {
  label: string;
  value: string | null;
};

const LABEL = 'w-44 shrink-0 truncate text-xs text-muted';

/** What the app found on this machine: the graphics card, the tools it runs, and where the models are. */
export function RuntimeFacts() {
  const { t, locale } = useMessages('settings');
  const info = useStore(systemStore, selectSystemInfo);
  const gpu = useStore(systemStore, selectGpu);

  const rows: RuntimeRow[] = [
    { label: t('gpu'), value: gpu === undefined ? null : gpuLine(gpu, locale) },
    { label: t('runtimePython'), value: info?.pythonEnvPath ?? null },
    { label: t('runtimeVspipe'), value: info?.vsPipePath ?? null },
    { label: t('runtimeFfmpeg'), value: info?.ffmpegPath ?? null },
    { label: t('runtimeModels'), value: info?.modelsDir ?? null },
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
            {row.value ?? t('notFound')}
          </span>
        </div>
      ))}
      <div className="mt-1 self-start">
        <Button
          variant="ghost"
          onClick={() => send({ type: 'shell:openFolder', folder: 'models' })}
        >
          {t('openModels')}
        </Button>
      </div>
    </div>
  );
}

function gpuLine(gpu: GpuInfo, locale: Locale): string {
  const memory =
    gpu.vramMb === null ? '' : ` · ${formatGigabytes(Math.round(gpu.vramMb / 1024), locale)}`;

  return gpu.name + memory;
}
