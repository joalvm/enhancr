import type { PropsWithChildren } from 'react';

type FieldProps = {
  label: string;
  /** The sentence under the control that says what the setting is for. */
  hint?: string;
};

/** One setting, read top to bottom: what it is, the control, and what it is for. */
export function Field({ label, hint, children }: PropsWithChildren<FieldProps>) {
  return (
    <div data-part="field" className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm text-primary">{label}</span>
      {children}
      {hint === undefined ? null : <span className="text-xs leading-snug text-muted">{hint}</span>}
    </div>
  );
}
