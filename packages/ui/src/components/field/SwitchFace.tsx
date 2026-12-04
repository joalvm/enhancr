import { cn } from '../../lib/cn';

/** What a switch looks like — track and knob. On is the accent; off is grey. */
export function SwitchFace({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-100',
        checked ? 'bg-accent-solid' : 'bg-surface-selected',
      )}
    >
      <span
        className={cn(
          'absolute size-3 rounded-full transition-[left] duration-100 ease-linear',
          checked ? 'left-3.5 bg-accent-foreground' : 'left-0.5 bg-secondary',
        )}
      />
    </span>
  );
}
