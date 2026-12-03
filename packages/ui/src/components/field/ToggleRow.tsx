import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';
import { SwitchFace } from './SwitchFace';

type ToggleRowProps = {
  label: string;
  /** The sentence under the name that says what switching it on does. */
  hint: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
};

/**
 * A fix the user switches on. The whole row is the switch — clicking the
 * words works like clicking the knob — and what it takes to tune it appears
 * underneath, in line with its name, for as long as it is on.
 */
export function ToggleRow({
  label,
  hint,
  checked,
  onToggle,
  children,
}: PropsWithChildren<ToggleRowProps>) {
  return (
    <div data-part="toggle-row" data-checked={checked}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onToggle(!checked)}
        className="flex min-h-control w-full min-w-0 items-start gap-2.5 rounded-sm px-1.5 py-1 text-left transition-colors duration-100 hover:bg-surface-hover"
      >
        <SwitchFace checked={checked} />
        <span className="min-w-0 flex-1">
          <span
            className={cn('block text-sm leading-5', checked ? 'text-primary' : 'text-secondary')}
          >
            {label}
          </span>
          <span className="block text-xs leading-snug text-muted">{hint}</span>
        </span>
      </button>
      {checked ? <div className="flex flex-col gap-2 py-1.5 pr-1.5 pl-13">{children}</div> : null}
    </div>
  );
}
