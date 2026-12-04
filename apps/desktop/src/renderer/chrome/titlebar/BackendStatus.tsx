import { formatGigabytes, useMessages } from '@i18n';
import { cn, StatusDot } from '@ui';
import { useStore } from 'zustand';
import { activityStore, selectBusy } from '../../shell/activity-store';
import { connectionStore, selectConnected } from '../../shell/connection-store';
import { selectGpu, selectSystemInfo, systemStore } from '../../shell/system-store';

const BASE = 'flex shrink-0 items-center gap-1.5 text-xs';

/**
 * Whether the app is ready to work and which graphics card does the work — the
 * two facts everything else depends on — and, while it is idle, that it is free.
 */
export function BackendStatus() {
  const { t, locale } = useMessages('shell');
  const connected = useStore(connectionStore, selectConnected);
  const info = useStore(systemStore, selectSystemInfo);
  const gpu = useStore(systemStore, selectGpu);
  const busy = useStore(activityStore, selectBusy);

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
  const label = gpu.name + memory;
  // An idle card says it is free to take work; a busy one leaves that to the queue's progress.
  const shown = busy ? label : `${label} · ${t('backend.ready')}`;

  return (
    <span
      data-part="backend-status"
      data-state="ready"
      title={shown}
      className={cn(BASE, 'max-w-72 text-muted')}
    >
      <StatusDot tone="success" />
      <span className="truncate">{shown}</span>
    </span>
  );
}
