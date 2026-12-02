import { msg } from '../../../app/messages';
import { Slider } from '../../../components/ui/Slider';
import { onScale, type StrengthSetting, strengthOf } from '../../lib/strength';

type StrengthSliderProps = {
  label: string;
  /** Whose everyday range the slider runs along. */
  setting: StrengthSetting;
  value: number;
  onChange: (value: number) => void;
};

/** "How much" as a person feels it: a drag between Gentle and Strong, with no number in sight. */
export function StrengthSlider({ label, setting, value, onChange }: StrengthSliderProps) {
  const range = strengthOf(setting);

  return (
    <div data-part="strength" className="flex flex-col gap-0.5">
      <span className="text-xs text-secondary">{label}</span>
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs text-muted">{msg.common.strengthLow}</span>
        <Slider label={label} value={onScale(value, range)} range={range} onChange={onChange} />
        <span className="shrink-0 text-xs text-muted">{msg.common.strengthHigh}</span>
      </div>
    </div>
  );
}
