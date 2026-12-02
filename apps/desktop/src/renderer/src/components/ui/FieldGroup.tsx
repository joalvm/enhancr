import type { PropsWithChildren } from 'react';

type FieldGroupProps = PropsWithChildren<{
  /** The name of the setting the fields belong to. */
  title: string;
}>;

/** The fields of one setting under its name, so a page of them still reads as separate settings. */
export function FieldGroup({ title, children }: FieldGroupProps) {
  return (
    <div data-part="field-group" className="flex min-w-0 flex-col gap-2">
      <span className="text-xs font-emphasis text-secondary">{title}</span>
      {children}
    </div>
  );
}
