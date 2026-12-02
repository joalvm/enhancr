import type { SelectOption } from './lib/select-groups';

type SegmentedProps = {
  label: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
};

const OPTION =
  'h-control-sm min-w-0 flex-1 rounded-sm px-2.5 text-xs whitespace-nowrap text-secondary transition-colors duration-100 hover:text-primary aria-pressed:bg-overlay aria-pressed:font-emphasis aria-pressed:text-primary';

/** Two or three choices that are always in sight — the whole range at a glance. */
export function Segmented({ label, options, value, onChange }: SegmentedProps) {
  return (
    <fieldset
      data-part="segmented"
      aria-label={label}
      className="flex h-control min-w-0 items-center gap-0.5 rounded-sm border border-control bg-well p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={OPTION}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
