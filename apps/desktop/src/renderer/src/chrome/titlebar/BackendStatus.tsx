import { useStore } from 'zustand';
import { msg } from '../../app/messages';
import { cn } from '../../components/ui/cn';
import { StatusDot } from '../../components/ui/StatusDot';
import { connectionStore, selectConnected } from '../../shell/connection-store';
import { selectGpu, selectSystemInfo, systemStore } from '../../shell/system-store';

const BASE = 'flex shrink-0 items-center gap-1.5 text-xs';

/**
 * Whether the app is ready to work and which graphics card does the work — the
 * two facts everything else depends on.
 */
export function BackendStatus() {
  const connected = useStore(connectionStore, selectConnected);
  const info = useStore(systemStore, selectSystemInfo);
  const gpu = useStore(systemStore, selectGpu);

  if (!connected) {
    return (
      <span data-part="backend-status" data-state="connecting" className={cn(BASE, 'text-warning')}>
        <StatusDot tone="warning" waiting />
        {msg.backend.connecting}
      </span>
    );
  }

  // The machine has not been read yet: saying it has no graphics card would be a guess.
  if (info === null) {
    return <span data-part="backend-status" data-state="reading" className={BASE} />;
  }

  if (gpu === undefined) {
    return (
      <span data-part="backend-status" data-state="no-gpu" className={cn(BASE, 'text-danger')}>
        <StatusDot tone="danger" />
        {msg.backend.noGpu}
      </span>
    );
  }

  const memory = gpu.vramMb === null ? '' : ` · ${String(Math.round(gpu.vramMb / 1024))} GB`;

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
