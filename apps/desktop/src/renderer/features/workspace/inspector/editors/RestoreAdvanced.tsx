import { RestoreDetailAdvanced } from './RestoreDetailAdvanced';
import { RestoreNoiseAdvanced } from './RestoreNoiseAdvanced';
import { DebandMode } from './restore/DebandMode';
import { GrainMode } from './restore/GrainMode';
import { SpatialMode } from './restore/SpatialMode';

/** The fixes few videos need, then the numbers behind every fix that is on. */
export function RestoreAdvanced() {
  return (
    <>
      <DebandMode />
      <SpatialMode />
      <GrainMode />
      <RestoreNoiseAdvanced />
      <RestoreDetailAdvanced />
    </>
  );
}
