import type { ReactNode } from 'react';

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const toneClass: Record<BadgeTone, string> = {
  neutral: 'text-secondary bg-surface-hover border-hairline-strong',
  accent: 'text-accent bg-accent-faint border-accent/25',
  success: 'text-success bg-success/10 border-success/25',
  warning: 'text-warning bg-warning/10 border-warning/25',
  danger: 'text-danger bg-danger/10 border-danger/25',
};

type BadgeProps = {
  tone?: BadgeTone;
  children: ReactNode;
};

export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex h-5 items-center rounded-full border px-2 text-2xs font-[510] leading-none ${toneClass[tone]}`}
    >
      {children}
    </span>
  );
}
