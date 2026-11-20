import { ChevronDown } from 'lucide-react';

type SelectOption = { value: string; label: string };

type SelectProps = {
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
};

export function Select({ options, value, onChange, disabled, ariaLabel }: SelectProps) {
  return (
    <div className="relative inline-flex">
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-[30px] appearance-none rounded-md border border-hairline-strong bg-surface-raised pr-7 pl-2.5 text-sm text-primary hover:bg-surface-hover disabled:opacity-40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        strokeWidth={1.5}
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
