import { useState } from 'react';

/** What a typed number may be: the ends of its range, and how far one step moves it. */
type NumberRange = {
  min?: number;
  max?: number;
  step?: number;
};

type NumberInputProps = {
  label: string;
  value: number;
  /** The range the typed number has to fall in. */
  range: NumberRange;
  onChange: (value: number) => void;
};

const CONTROL =
  'h-control w-24 shrink-0 rounded-sm border border-control bg-well px-2.5 text-left text-sm tabular-nums text-primary transition-colors duration-100 hover:border-hairline-strong hover:bg-surface-hover';

/** A typed number is inside the allowed range when there is a range at all. */
function insideRange(typed: number, range: NumberRange): boolean {
  return (
    (range.min === undefined || typed >= range.min) &&
    (range.max === undefined || typed <= range.max)
  );
}

/**
 * A number one can type into. The text being typed is the user's until it
 * parses inside the range; "0." is allowed on the way to "0.5".
 */
export function NumberInput({ label, value, range, onChange }: NumberInputProps) {
  const { min, max, step = 1 } = range;
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);

  // A new value from outside replaces what is shown — unless it is being typed.
  if (!editing && Number(text) !== value) {
    setText(String(value));
  }

  return (
    <input
      data-part="number-input"
      type="number"
      aria-label={label}
      title={label}
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={text}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false);
        setText(String(value));
      }}
      onChange={(event) => {
        const typedText = event.target.value;
        const typed = Number(typedText);

        setText(typedText);

        if (typedText !== '' && Number.isFinite(typed) && insideRange(typed, range)) {
          onChange(typed);
        }
      }}
      className={CONTROL}
    />
  );
}
