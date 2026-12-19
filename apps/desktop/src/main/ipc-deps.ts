import type { ExportService } from './services/export';
import type { JobStore } from './services/jobs';
import type { PipelineClient } from './services/pipeline';
import type { PreviewService } from './services/preview';
import type { ProcessingScheduler } from './services/processing';
import type { ProjectStore } from './services/projects';
import type { RuntimePaths } from './services/runtime-paths';
import { defaultOutputDir, type SettingsStore } from './services/settings';

export type IpcDeps = {
  settings: SettingsStore;
  jobs: JobStore;
  previews: PreviewService;
  projects: ProjectStore;
  processing: ProcessingScheduler;
  exports: ExportService;
  pipeline: PipelineClient;
  runtime: RuntimePaths;
  /** Opens a folder in the system's file manager. */
  openPath: (folder: string) => Promise<string>;
  documents: string;
};

/** The folder finished videos go to: the user's choice, or the app's own under Documents. */
export function outputDir(deps: Pick<IpcDeps, 'settings' | 'documents'>): string {
  return deps.settings.get().paths.outputDir ?? defaultOutputDir(deps.documents);
}
