import type { StoreApi } from 'zustand/vanilla';
import type { WorkspaceActions, WorkspaceSlice } from '../workspace.slice';

export type WorkspaceStore = WorkspaceSlice & WorkspaceActions;
export type SetState = StoreApi<WorkspaceStore>['setState'];
export type GetState = StoreApi<WorkspaceStore>['getState'];
