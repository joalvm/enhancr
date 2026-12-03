import { cva } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import type { SelectOption } from '../../lib/select-groups';

const segmentOptionVariants = cva(
  'h-control-sm min-w-0 flex-1 rounded-sm px-2.5 text-xs whitespace-nowrap transition-colors duration-100',
  {
    variants: {
      selected: {
        true: 'bg-overlay font-emphasis text-primary shadow-float',
        false: 'text-secondary hover:text-primary',
      },
    },
    defaultVariants: {
      selected: false,
    },
  },
);

type SegmentedControlProps<T extends string = string> = {
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Two to four choices always in sight — the whole range at a glance. */
export function SegmentedControl<T extends string = string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <fieldset
      data-part="segmented"
      aria-label={label}
      className="flex h-control min-w-0 items-center gap-0.5 rounded-sm border border-control bg-well p-0.5"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            data-part="segmented-option"
            data-selected={selected}
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(segmentOptionVariants({ selected }))}
          >
            {option.label}
          </button>
        );
      })}
    </fieldset>
  );
}
