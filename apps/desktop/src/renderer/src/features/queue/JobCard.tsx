import type { JobState, JobStatus } from '@contracts';
import { RotateCcw, Trash2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Progress } from '../../components/ui/Progress';
import { call } from '../../runtime/bridge';
import { basename, formatEta, formatFps, formatFrames } from '../../runtime/format';

export function JobCard({ state }: { state: JobState }) {
  const running = state.status === 'running';
  const failed = state.status === 'failed';

  return (
    <article className="rounded-lg border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-[510] text-primary">
            {basename(state.spec.inputPath)}
          </h2>
          <div className="mt-1.5 flex items-center gap-1.5">
            {state.spec.steps.map((step) => (
              <Badge key={step.kind} tone="neutral">
                {step.kind}
              </Badge>
            ))}
            <Badge tone="neutral">{state.spec.output.container}</Badge>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {failed ? (
            <CardAction
              label="Retry"
              onClick={() => void call({ type: 'jobs:retry', id: state.spec.id })}
            >
              <RotateCcw size={14} strokeWidth={1.5} />
            </CardAction>
          ) : null}
          {running ? (
            <CardAction
              label="Cancel"
              onClick={() => void call({ type: 'jobs:cancel', id: state.spec.id })}
            >
              <X size={14} strokeWidth={1.5} />
            </CardAction>
          ) : (
            <CardAction
              label="Remove"
              onClick={() => void call({ type: 'jobs:remove', id: state.spec.id })}
            >
              <Trash2 size={14} strokeWidth={1.5} />
            </CardAction>
          )}
        </div>
      </div>

      <div className="mt-3">
        <Progress value={state.progress} status={progressStatus[state.status]} />
      </div>

      <div className="mt-2 flex items-center justify-between text-2xs text-muted">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                state.status === 'running'
                  ? 'animate-pulse bg-accent'
                  : statusDotClass[state.status]
              }`}
            />
            {state.status}
          </span>
          {state.error !== null ? (
            <span className="truncate text-danger">{state.error}</span>
          ) : null}
        </span>
        <span className="tabular flex items-center gap-3">
          {running ? <span>{formatFps(state.fps)}</span> : null}
          <span>{formatFrames(state.currentFrame, state.totalFrames)}</span>
          {running ? <span>ETA {formatEta(state.etaSeconds)}</span> : null}
          <span className="tabular">{Math.round(state.progress * 100)}%</span>
        </span>
      </div>
    </article>
  );
}

const statusDotClass: Record<JobStatus, string> = {
  queued: 'bg-faint',
  running: 'bg-accent',
  completed: 'bg-success',
  failed: 'bg-danger',
  cancelled: 'bg-faint',
};

const progressStatus: Record<JobStatus, 'running' | 'done' | 'error' | 'queued' | 'cancelled'> = {
  queued: 'queued',
  running: 'running',
  completed: 'done',
  failed: 'error',
  cancelled: 'cancelled',
};

type CardActionProps = {
  label: string;
  onClick: () => void;
  children: ReactNode;
};

function CardAction({ label, onClick, children }: CardActionProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md text-secondary transition-colors hover:bg-surface-hover hover:text-primary"
    >
      {children}
    </button>
  );
}
