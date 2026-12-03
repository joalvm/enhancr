import { cn } from '../../lib/cn';

/** What a switch looks like — track and knob. Uses accent-solid for AA/AAA knob contrast across all themes. */
export function SwitchFace({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative mt-px inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-100',
        checked ? 'border-accent-solid bg-accent-solid' : 'border-control bg-surface-active',
      )}
    >
      <span
        className={cn(
          'absolute size-4 rounded-full transition-[left] duration-100 ease-linear',
          checked ? 'left-4.5 bg-accent-foreground' : 'left-0.5 bg-secondary',
        )}
      />
    </span>
  );
}
