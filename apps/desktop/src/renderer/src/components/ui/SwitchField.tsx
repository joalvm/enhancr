import { Switch } from './Switch';

type SwitchFieldProps = {
  label: string;
  /** The sentence beside the switch that says what turning it on does. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** An on-or-off setting on one line: what it is and what it does on the left, the switch on the right. */
export function SwitchField({ label, hint, checked, onChange }: SwitchFieldProps) {
  return (
    <div data-part="switch-field" className="flex min-h-control items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-sm text-primary">{label}</span>
        {hint === undefined ? null : (
          <span className="mt-0.5 block text-xs leading-snug text-muted">{hint}</span>
        )}
      </span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  );
}
