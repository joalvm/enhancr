import { useMessages } from '@i18n';
import { PRESET_IDS } from '../../workspace.slice';
import { PresetButton } from './PresetButton';

/** An empty chain's way in: four common jobs, each a press away, or one step at a time by hand. */
export function PresetPicker() {
  const { t } = useMessages('workspace');

  return (
    <div data-part="preset-picker" className="flex flex-col gap-2">
      <h3 className="px-0.5 pb-1 text-xs font-heading text-secondary">{t('chain.start')}</h3>
      {PRESET_IDS.map((preset) => (
        <PresetButton key={preset} preset={preset} />
      ))}
      <div className="mx-0.5 my-2 flex items-center gap-2.5 text-2xs text-muted">
        <span className="h-px flex-1 bg-hairline" />
        {t('chain.or')}
        <span className="h-px flex-1 bg-hairline" />
      </div>
    </div>
  );
}
