import { formatGigabytes, useMessages } from '@i18n';
import { cn, StatusDot } from '@ui';
import { useStore } from 'zustand';
import { connectionStore, selectConnected } from '../../shell/connection-store';
import { selectGpu, selectSystemInfo, systemStore } from '../../shell/system-store';

const BASE = 'flex shrink-0 items-center gap-1.5 text-xs';

/**
 * Whether the app is ready to work and which graphics card does the work — the
 * two facts everything else depends on.
 */
export function BackendStatus() {
  const { t, locale } = useMessages('shell');
  const connected = useStore(connectionStore, selectConnected);
  const info = useStore(systemStore, selectSystemInfo);
  const gpu = useStore(systemStore, selectGpu);

  if (!connected) {
    return (
      <span data-part="backend-status" data-state="connecting" className={cn(BASE, 'text-warning')}>
        <StatusDot tone="warning" waiting />
        {t('backend.connecting')}
      </span>
    );
  }

  if (info === null) {
    return <span data-part="backend-status" data-state="reading" className={BASE} />;
  }

  if (gpu === undefined) {
    return (
      <span data-part="backend-status" data-state="no-gpu" className={cn(BASE, 'text-danger')}>
        <StatusDot tone="danger" />
        {t('backend.noGpu')}
      </span>
    );
  }

  const memory =
    gpu.vramMb === null ? '' : ` · ${formatGigabytes(Math.round(gpu.vramMb / 1024), locale)}`;

  return (
    <span
      data-part="backend-status"
      data-state="ready"
      title={gpu.name + memory}
      className={cn(BASE, 'max-w-64 text-muted')}
    >
      <StatusDot tone="success" />
      <span className="truncate">{gpu.name}</span>
    </span>
  );
}
