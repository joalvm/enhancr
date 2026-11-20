type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
};

export function Switch({ checked, onChange, disabled, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[18px] w-8 shrink-0 rounded-full border transition-colors duration-100 disabled:opacity-40 ${
        checked ? 'border-accent bg-accent' : 'border-hairline-strong bg-surface-active'
      }`}
    >
      <span
        className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full transition-[left] duration-100 ${
          checked ? 'left-[15px] bg-white' : 'left-[3px] bg-secondary'
        }`}
      />
    </button>
  );
}
