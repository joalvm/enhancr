import type { ReactNode } from 'react';

type SectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

/** Card section with a quiet header — the rhythm of every view.
    Callers compose actions themselves in the tree, next to the title. */
export function Section({ title, description, children }: SectionProps) {
  return (
    <section className="rounded-lg border border-hairline bg-surface">
      <header className="px-4 pt-3.5 pb-2">
        <h2 className="text-md font-[590] text-primary">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </header>
      <div className="hairline-t" />
      <div className="px-4 py-2.5">{children}</div>
    </section>
  );
}
