import { useConnection } from '../runtime/connection';
import { basename, formatEta, formatFps, formatVram } from '../runtime/format';
import { useJobs } from '../runtime/jobs';
import { useSystem } from '../runtime/system';
import { Progress } from './ui/Progress';

export function StatusBar() {
  const connected = useConnection((s) => s.connected);
  const info = useSystem((s) => s.info);
  const running = useJobs((s) => s.jobs.find((j) => j.status === 'running'));

  // Hardware evaluation runs once at startup and never blocks: the dot turns
  // amber on a compute-less GPU, but every feature stays reachable.
  const gpu = info?.gpus?.[0];
  const gpuOk = gpu?.vendor === 'nvidia';

  return (
    <footer className="hairline-t flex h-7 shrink-0 items-center justify-between bg-surface px-4 text-2xs text-muted">
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-success' : 'bg-faint'}`} />
          {connected ? 'Backend connected' : 'Backend offline'}
        </span>
        <span
          className="flex items-center gap-1.5"
          title={
            gpu
              ? `${gpu.name}${formatVram(gpu.vramMb)}${gpu.driverVersion ? ` · driver ${gpu.driverVersion}` : ''}`
              : undefined
          }
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${gpu === undefined ? 'bg-faint' : gpuOk ? 'bg-success' : 'bg-warning'}`}
          />
          {gpu === undefined ? 'GPU: detecting…' : `${gpu.name}${formatVram(gpu.vramMb)}`}
        </span>
        {running ? (
          <span className="tabular">
            {basename(running.spec.inputPath)} · {formatFps(running.fps)} · ETA{' '}
            {formatEta(running.etaSeconds)}
          </span>
        ) : null}
      </div>
      {running ? (
        <span className="tabular w-40">
          <Progress value={running.progress} />
        </span>
      ) : (
        <span>GPL-3.0</span>
      )}
    </footer>
  );
}
