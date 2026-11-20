type NumberInputProps = {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  ariaLabel?: string;
};

export function NumberInput({ value, onChange, min, max, ariaLabel }: NumberInputProps) {
  return (
    <input
      type="number"
      aria-label={ariaLabel}
      value={value}
      min={min}
      max={max}
      onChange={(event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
      }}
      className="tabular h-[30px] w-20 rounded-md border border-hairline-strong bg-surface-raised px-2.5 text-sm text-primary hover:bg-surface-hover"
    />
  );
}
