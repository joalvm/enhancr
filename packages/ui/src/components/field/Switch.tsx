import { SwitchFace } from './SwitchFace';

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean | undefined;
};

/** On or off, with one state name: "checked". */
export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      data-part="switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex h-control-sm shrink-0 items-center rounded-full disabled:opacity-40"
    >
      <SwitchFace checked={checked} />
    </button>
  );
}
