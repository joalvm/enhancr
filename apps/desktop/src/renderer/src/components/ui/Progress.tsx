type ProgressProps = {
  value: number; // 0..1
  status?: 'running' | 'done' | 'error' | 'queued' | 'cancelled';
};

const fillClass = {
  running: 'bg-accent',
  done: 'bg-success',
  error: 'bg-danger',
  queued: 'bg-muted',
  cancelled: 'bg-faint',
} as const;

export function Progress({ value, status = 'running' }: ProgressProps) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-track">
      <div
        className={`h-full rounded-full transition-[width] duration-200 ease-linear ${fillClass[status]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
