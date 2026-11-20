import { useConnection } from '../runtime/connection';
import { basename, formatEta, formatFps } from '../runtime/format';
import { useJobs } from '../runtime/jobs';
import { Progress } from './ui/Progress';

export function StatusBar() {
  const connected = useConnection((s) => s.connected);
  const running = useJobs((s) => s.jobs.find((j) => j.status === 'running'));

  return (
    <footer className="hairline-t flex h-7 shrink-0 items-center justify-between bg-surface px-4 text-2xs text-muted">
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-success' : 'bg-faint'}`} />
          {connected ? 'Backend connected' : 'Backend offline'}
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
