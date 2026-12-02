import type { ReactNode } from 'react';
import { SHOWN_FIXES, type ShownFix } from '../../lib/steps';
import { DebandMode } from './restore/DebandMode';
import { DenoiseMode } from './restore/DenoiseMode';
import { GrainMode } from './restore/GrainMode';
import { SharpenMode } from './restore/SharpenMode';
import { SpatialMode } from './restore/SpatialMode';
import { TemporalMode } from './restore/TemporalMode';

// One row per fix, chosen from a typed table — no branching on the mode.
const ROWS = {
  deband: DebandMode,
  temporal: TemporalMode,
  denoiseML: DenoiseMode,
  spatial: SpatialMode,
  sharpen: SharpenMode,
  grain: GrainMode,
} satisfies Record<ShownFix, () => ReactNode>;

/** A clean-up as a person chooses it: each fix switched on or off, with what it does written under its name. */
export function RestoreEditor() {
  return SHOWN_FIXES.map((mode) => {
    const Row = ROWS[mode];

    return <Row key={mode} />;
  });
}
