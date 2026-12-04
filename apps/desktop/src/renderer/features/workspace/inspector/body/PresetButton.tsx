import { useMessages } from '@i18n';
import { CardButton, Chip, IconTile } from '@ui';
import { Activity, CassetteTape, type LucideIcon, Maximize2, PenTool } from 'lucide-react';
import { FIGURE_CHIPS, PRESET_CHIPS } from '../../lib/presets';
import type { PresetId } from '../../workspace.slice';
import { useApplyPreset } from '../hooks/use-apply-preset';

const ICON: Record<PresetId, LucideIcon> = {
  vhs: CassetteTape,
  uhd: Maximize2,
  smooth: Activity,
  anime: PenTool,
};

type PresetButtonProps = {
  preset: PresetId;
};

/** One preset as a card: what it is for, and in chips what it does. Pressing it sets up the chain. */
export function PresetButton({ preset }: PresetButtonProps) {
  const { t } = useMessages('workspace');
  const { ready, apply } = useApplyPreset();
  const Icon = ICON[preset];

  return (
    <CardButton look="tile" disabled={!ready(preset)} onClick={() => apply(preset)}>
      <IconTile size="md">
        <Icon aria-hidden="true" size={16} strokeWidth={1.6} />
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-emphasis text-primary">{t(`preset.name.${preset}`)}</span>
        <span className="text-xs text-muted">{t(`preset.about.${preset}`)}</span>
        <span className="mt-0.5 flex flex-wrap gap-1">
          {PRESET_CHIPS[preset].map((chip) => (
            <Chip key={chip} look={FIGURE_CHIPS.has(chip) ? 'figure' : 'word'}>
              {t(`preset.chip.${chip}`)}
            </Chip>
          ))}
        </span>
      </span>
    </CardButton>
  );
}
