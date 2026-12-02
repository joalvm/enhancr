type MeterProps = {
  /** 0 to 1. */
  value: number;
  tone: 'running' | 'done' | 'error' | 'idle';
};

const TONE: Record<MeterProps['tone'], string> = {
  running: 'text-accent',
  done: 'text-success',
  error: 'text-danger',
  idle: 'text-faint',
};

/** A hairline gauge of how far a job has come; its color is its state. */
export function Meter({ value, tone }: MeterProps) {
  return (
    <progress
      data-part="meter"
      max={1}
      value={Math.max(0, Math.min(1, value))}
      aria-hidden="true"
      className={`meter h-0.5 w-full ${TONE[tone]}`}
    />
  );
}
