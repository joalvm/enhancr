/** How far a slider runs and in what steps. */
type SliderRange = {
  min: number;
  max: number;
  step: number;
};

type SliderProps = {
  label: string;
  value: number;
  range: SliderRange;
  onChange: (value: number) => void;
  disabled?: boolean | undefined;
};

/** How much of something, dragged instead of typed. The scale it runs along is whoever asks for it. */
export function Slider({ label, value, range, onChange, disabled }: SliderProps) {
  const share = range.max > range.min ? (value - range.min) / (range.max - range.min) : 0;

  return (
    <div data-part="slider" className="relative flex h-5 min-w-0 flex-1 items-center">
      <span
        aria-hidden="true"
        // style-policy: the filled share of the track is runtime geometry, resolved in CSS
        style={{ '--fill': Math.max(0, Math.min(1, share)) } as Record<string, number>}
        className="track-fill pointer-events-none absolute inset-x-0 h-1 rounded-full"
      />
      <input
        type="range"
        aria-label={label}
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="range-input relative h-5 w-full"
      />
    </div>
  );
}
