import type { JobSpec, VideoProbe } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../../bridge/bridge';
import { chainActions } from './store/chain-actions';
import { runActions } from './store/run-actions';
import type { WorkspaceStore } from './store/store-api';
import { viewActions } from './store/view-actions';
import { initialWorkspaceSlice, type WorkspaceDeps } from './workspace.slice';

export type { WorkspaceStore } from './store/store-api';

export function createWorkspaceStore(deps: WorkspaceDeps): StoreApi<WorkspaceStore> {
  return createStore<WorkspaceStore>()((set, get) => ({
    ...initialWorkspaceSlice(),
    ...chainActions(set, get),
    ...viewActions(set, get, deps),
    ...runActions(set, get, deps),
  }));
}

/** The chain being set up, wired to the main process through the bridge. */
export const workspaceStore = createWorkspaceStore({
  probe: (path) => call<VideoProbe>({ type: 'media:probe', path }),
  createJob: (spec, start) => call<JobSpec>({ type: 'jobs:create', spec, start }),
  startPreview: (spec, range) => call<unknown>({ type: 'preview:start', spec, range }),
  cancelPreview: () => call<unknown>({ type: 'preview:cancel' }),
});
