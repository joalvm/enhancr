import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';

const meterVariants = cva('meter w-full', {
  variants: {
    tone: {
      running: 'text-accent-solid',
      preparing: 'text-warning',
      done: 'text-success',
      error: 'text-danger-solid',
      idle: 'text-faint',
    },
    weight: {
      hairline: 'h-0.5',
      bar: 'h-1 rounded-full',
      thick: 'h-1.5 rounded-full',
    },
  },
  defaultVariants: {
    weight: 'hairline',
  },
});

type MeterProps = VariantProps<typeof meterVariants> & {
  /** 0 to 1. */
  value: number;
  tone: 'running' | 'preparing' | 'done' | 'error' | 'idle';
};

/** A gauge of how far a job has come; its color is its state, its weight is how much it matters there. */
export function Meter({ value, tone, weight }: MeterProps) {
  return (
    <progress
      data-part="meter"
      data-tone={tone}
      max={1}
      value={Math.max(0, Math.min(1, value))}
      aria-hidden="true"
      className={cn(meterVariants({ tone, weight }))}
    />
  );
}
