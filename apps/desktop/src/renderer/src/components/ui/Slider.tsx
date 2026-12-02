/** How far a slider runs and in what steps. */
export type SliderRange = {
  min: number;
  max: number;
  step: number;
};

type SliderProps = {
  label: string;
  value: number;
  range: SliderRange;
  onChange: (value: number) => void;
};

/** How much of something, dragged instead of typed. The scale it runs along is whoever asks for it. */
export function Slider({ label, value, range, onChange }: SliderProps) {
  return (
    <input
      type="range"
      data-part="slider"
      aria-label={label}
      min={range.min}
      max={range.max}
      step={range.step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="slider min-w-0 flex-1"
    />
  );
}
