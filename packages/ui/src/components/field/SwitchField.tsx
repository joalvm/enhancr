import { cn } from '../../lib/cn';
import { Switch } from './Switch';

type SwitchFieldProps = {
  label: string;
  /** The sentence under the name that says what turning it on does. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

/** An on-or-off setting on one line: what it is on the left, the switch on the right. */
export function SwitchField({ label, hint, checked, onChange, disabled }: SwitchFieldProps) {
  return (
    <div
      data-part="switch-field"
      className="flex min-h-control-sm items-center justify-between gap-3"
    >
      <span className="min-w-0">
        <span className={cn('block text-sm', checked ? 'text-primary' : 'text-secondary')}>
          {label}
        </span>
        {hint === undefined ? null : (
          <span className="mt-0.5 block text-xs leading-snug text-muted">{hint}</span>
        )}
      </span>
      <Switch label={label} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}
