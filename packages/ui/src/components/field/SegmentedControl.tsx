import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/cn';
import type { SelectOption } from '../../lib/select-groups';

const groupVariants = cva('flex min-w-0 items-center gap-0.5 p-0.5', {
  variants: {
    surface: {
      toolbar: 'rounded-btn bg-surface-raised',
      card: 'rounded-sm bg-well',
    },
    width: {
      fit: 'self-start',
      fill: 'w-full',
    },
  },
  defaultVariants: {
    surface: 'card',
    width: 'fit',
  },
});

const optionVariants = cva(
  'min-w-0 rounded-sm px-3 text-xs whitespace-nowrap transition-colors duration-100 disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      surface: {
        toolbar: 'h-6.5',
        card: 'h-6',
      },
      selected: {
        true: 'text-primary',
        false: 'text-secondary hover:text-primary',
      },
      width: {
        fit: '',
        fill: 'flex-1',
      },
    },
    compoundVariants: [
      { surface: 'toolbar', selected: true, class: 'bg-surface-active' },
      { surface: 'card', selected: true, class: 'bg-surface-selected' },
    ],
    defaultVariants: {
      surface: 'card',
      selected: false,
      width: 'fit',
    },
  },
);

type SegmentedControlProps<T extends string = string> = VariantProps<typeof groupVariants> & {
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

/** Two to four choices always in sight — the whole range at a glance. */
export function SegmentedControl<T extends string = string>({
  label,
  options,
  value,
  surface,
  width,
  onChange,
  disabled,
}: SegmentedControlProps<T>) {
  return (
    <fieldset
      data-part="segmented"
      aria-label={label}
      className={cn(groupVariants({ surface, width }))}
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
            title={option.hint}
            disabled={option.disabled || disabled}
            onClick={() => onChange(option.value)}
            className={cn(optionVariants({ surface, selected, width }))}
          >
            {option.label}
          </button>
        );
      })}
    </fieldset>
  );
}
