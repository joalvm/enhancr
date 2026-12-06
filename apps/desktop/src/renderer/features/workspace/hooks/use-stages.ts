import { useMemo } from 'react';
import { useStore } from 'zustand';
import { modelsStore, selectCatalog } from '../../../shell/models-store';
import type { Facts } from '../lib/facts';
import { stages } from '../lib/stages';
import { selectOff, selectProbe, selectSteps } from '../workspace-selectors';
import { workspaceStore } from '../workspace-store';

/** The video going in, then what each enhancement hands to the next — the chain as the video will live it. */
export function useStages(): readonly Facts[] {
  const probe = useStore(workspaceStore, selectProbe);
  const steps = useStore(workspaceStore, selectSteps);
  const off = useStore(workspaceStore, selectOff);
  const catalog = useStore(modelsStore, selectCatalog);

  return useMemo(() => stages(probe, steps, catalog, off), [probe, steps, catalog, off]);
}
