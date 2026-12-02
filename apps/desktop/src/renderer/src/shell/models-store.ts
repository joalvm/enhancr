import type { ModelInfo } from '@contracts';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { call } from '../bridge/bridge';

export type EnginePhase = 'parsing' | 'building' | 'refitting' | 'done';

export type EngineBuild =
  | { state: 'building'; phase: EnginePhase }
  | { state: 'failed'; reason: string };

export type ModelsState = {
  catalog: ModelInfo[] | null;
  builds: Readonly<Record<string, EngineBuild>>;
};

export type ModelsActions = {
  load: () => Promise<void>;
  build: (modelId: string) => Promise<void>;
  buildProgress: (modelId: string, phase: EnginePhase) => void;
};

export type ModelsStore = ModelsState & ModelsActions;

type Dependencies = {
  list: () => Promise<ModelInfo[]>;
  compile: (modelId: string) => Promise<unknown>;
};

const NO_BUILDS: Readonly<Record<string, EngineBuild>> = {};

/** The model catalog as the backend reads it, and which engines are being compiled. */
export function createModelsStore(dependencies: Dependencies): StoreApi<ModelsStore> {
  return createStore<ModelsStore>()((set, get) => ({
    catalog: null,
    builds: NO_BUILDS,

    load: async () => {
      try {
        const catalog = await dependencies.list();
        set({ catalog: Array.isArray(catalog) ? catalog : [] });
      } catch {
        set({ catalog: null }); // nothing to show until the backend answers
      }
    },

    build: async (modelId) => {
      set({ builds: { ...get().builds, [modelId]: { state: 'building', phase: 'parsing' } } });

      try {
        await dependencies.compile(modelId);
        set({ builds: { ...get().builds, [modelId]: { state: 'building', phase: 'done' } } });
        await get().load();
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        set({ builds: { ...get().builds, [modelId]: { state: 'failed', reason } } });
      }
    },

    buildProgress: (modelId, phase) => {
      set({ builds: { ...get().builds, [modelId]: { state: 'building', phase } } });
    },
  }));
}

export function selectCatalog(state: ModelsState): ModelInfo[] | null {
  return state.catalog;
}

export function selectModelFor(modelId: string): (state: ModelsState) => ModelInfo | undefined {
  return (state) => state.catalog?.find((model) => model.id === modelId);
}

export function selectBuildFor(modelId: string): (state: ModelsState) => EngineBuild | undefined {
  return (state) => state.builds[modelId];
}

/** The model catalog as the backend reads it. */
export const modelsStore = createModelsStore({
  list: () => call<ModelInfo[]>({ type: 'models:list' }),
  compile: (modelId) => call<unknown>({ type: 'models:buildEngine', id: modelId }),
});

export function selectBuild(state: ModelsActions): ModelsActions['build'] {
  return state.build;
}
