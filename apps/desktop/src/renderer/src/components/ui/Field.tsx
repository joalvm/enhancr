import type { ReactNode } from 'react';

type FieldProps = {
  label: string;
  hint?: string;
  children: ReactNode;
};

/** Label + control row used by every parameter panel. */
export function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-2">
      <div className="min-w-0">
        <div className="text-sm text-primary">{label}</div>
        {hint ? <div className="mt-0.5 text-2xs leading-tight text-muted">{hint}</div> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
