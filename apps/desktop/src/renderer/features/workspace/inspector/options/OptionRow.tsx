import type { OptionKind } from '@contracts';
import { useMessages } from '@i18n';
import { CardButton, cn, Switch } from '@ui';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import type { OptionLimit } from '../../lib/option-limits';
import { selectIsOpen } from '../../workspace-selectors';
import { workspaceStore } from '../../workspace-store';
import { useOption } from '../hooks/use-option';
import { DebandPanel } from './DebandPanel';
import { DenoisePanel } from './DenoisePanel';
import { GrainPanel } from './GrainPanel';
import { InterpolatePanel } from './InterpolatePanel';
import { SharpenPanel } from './SharpenPanel';
import { SpatialPanel } from './SpatialPanel';
import { TemporalPanel } from './TemporalPanel';
import { UpscalePanel } from './UpscalePanel';

// What a person decides about each option — one panel per option, from a typed table.
const PANEL: Record<OptionKind, () => ReactNode> = {
  deband: DebandPanel,
  temporal: TemporalPanel,
  denoise: DenoisePanel,
  spatial: SpatialPanel,
  upscale: UpscalePanel,
  sharpen: SharpenPanel,
  grain: GrainPanel,
  interpolate: InterpolatePanel,
};

type OptionRowProps = {
  kind: OptionKind;
};

/** The words a blocked row tells: the missing model has a text of its own, the video reasons are reused. */
function reasonKey(
  limit: OptionLimit,
): 'limit.noModel' | `limit.${Exclude<OptionLimit, 'needsModel'>}` {
  return limit === 'needsModel' ? 'limit.noModel' : `limit.${limit}`;
}

/** The tone of the name: lit while the option is on, the grey of what cannot be picked while it is blocked. */
function nameTone(on: boolean, blocked: boolean): string {
  if (on) {
    return 'text-primary';
  }

  return blocked ? 'text-disabled' : 'text-secondary';
}

/** One option as a row: its switch and its name with what it does, its settings under the chevron. */
export function OptionRow({ kind }: OptionRowProps) {
  const { t } = useMessages('workspace');
  const { limit, on, toggle } = useOption(kind);
  const open = useStore(workspaceStore, selectIsOpen(kind));
  const name = t(`option.${kind}.name`);
  const blocked = limit !== null;
  const Panel = PANEL[kind];

  return (
    <div
      data-part="option-row"
      data-open={open}
      data-blocked={blocked}
      className={cn(
        'rounded-md border bg-surface-raised',
        open ? 'border-hairline-selected' : 'border-transparent',
      )}
    >
      {/* Tight enough that the eight rows and the video card fit the inspector at the window's usual size. */}
      <div data-part="option-row-head" className="flex items-center gap-2.5 px-2.5 py-1.5">
        <Switch label={name} checked={on} onChange={toggle} disabled={blocked} />
        <CardButton
          look="plain"
          expanded={open}
          onClick={() => workspaceStore.getState().toggleOpen(kind)}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn('truncate text-sm font-emphasis', nameTone(on, blocked))}>
              {name}
            </span>
            {/* What the row says under the name is never cut: a blocked one explains itself, legible. */}
            <span className={cn('text-xs leading-snug', blocked ? 'text-secondary' : 'text-muted')}>
              {blocked ? t(reasonKey(limit)) : t(`option.${kind}.desc`)}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            size={12}
            strokeWidth={1.5}
            className={cn(
              'shrink-0 text-muted transition-transform duration-100',
              open && 'rotate-180',
            )}
          />
        </CardButton>
      </div>
      {open ? (
        <div
          data-part="option-row-body"
          className="mx-2.5 mb-2.5 flex flex-col gap-2.5 pt-2.5 hairline-t"
        >
          <Panel />
        </div>
      ) : null}
    </div>
  );
}
