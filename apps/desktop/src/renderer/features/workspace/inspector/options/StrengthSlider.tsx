import { useMessages } from '@i18n';
import { Slider } from '@ui';
import { onScale, type StrengthSetting, strengthOf } from '../../lib/strength';

type StrengthSliderProps = {
  /** Names the slider for assistive technology. */
  label: string;
  /** Whose everyday range the slider runs along. */
  setting: StrengthSetting;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
};

/** "How much" as a person feels it: a drag between Gentle and Strong, with no number in sight. */
export function StrengthSlider({ label, setting, value, onChange, disabled }: StrengthSliderProps) {
  const { t } = useMessages('common');
  const range = strengthOf(setting);

  return (
    <div data-part="strength" className="flex items-center gap-2.5">
      <span className="shrink-0 text-2xs text-muted">{t('strengthLow')}</span>
      <Slider
        label={label}
        value={onScale(value, range)}
        range={range}
        disabled={disabled}
        onChange={onChange}
      />
      <span className="shrink-0 text-2xs text-muted">{t('strengthHigh')}</span>
    </div>
  );
}
