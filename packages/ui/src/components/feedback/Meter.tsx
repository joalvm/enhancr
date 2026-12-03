import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const meterVariants = cva('meter h-0.5 w-full', {
  variants: {
    tone: {
      running: 'text-accent',
      done: 'text-success',
      error: 'text-danger',
      idle: 'text-faint',
    },
  },
});

type MeterProps = VariantProps<typeof meterVariants> & {
  /** 0 to 1. */
  value: number;
  tone: 'running' | 'done' | 'error' | 'idle';
};

/** A hairline gauge of how far a job has come; its color is its state. */
export function Meter({ value, tone }: MeterProps) {
  return (
    <progress
      data-part="meter"
      data-tone={tone}
      max={1}
      value={Math.max(0, Math.min(1, value))}
      aria-hidden="true"
      className={cn(meterVariants({ tone }))}
    />
  );
}
