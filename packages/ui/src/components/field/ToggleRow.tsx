import type { PropsWithChildren } from 'react';
import { cn } from '../../lib/cn';
import { SwitchFace } from './SwitchFace';

type ToggleRowProps = {
  label: string;
  /** What switching it on does; said on hover, and to assistive technology. */
  hint: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  disabled?: boolean;
};

/**
 * A fix the user switches on. The whole row is the switch — its name on the
 * left, the knob on the right — and what it takes to tune it appears
 * underneath for as long as it is on.
 */
export function ToggleRow({
  label,
  hint,
  checked,
  onToggle,
  disabled,
  children,
}: PropsWithChildren<ToggleRowProps>) {
  return (
    <div data-part="toggle-row" data-checked={checked} className="flex flex-col gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        title={hint}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className="flex min-h-5 w-full min-w-0 items-center justify-between gap-3 rounded-xs text-left"
      >
        <span className={cn('min-w-0 text-sm', checked ? 'text-primary' : 'text-secondary')}>
          {label}
        </span>
        <SwitchFace checked={checked} />
      </button>
      {checked ? <div className="flex flex-col gap-2.5">{children}</div> : null}
    </div>
  );
}
