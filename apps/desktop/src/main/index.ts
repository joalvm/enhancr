import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { IpcEvent } from '@contracts';
import { app, type BrowserWindow, Menu, nativeTheme, powerSaveBlocker, shell } from 'electron';
import { registerIpc } from './ipc';
import { outputDir } from './ipc-deps';
import { ExportService } from './services/export';
import { JobStore } from './services/jobs';
import { PipelineClient } from './services/pipeline';
import { PreviewService, previewsPath } from './services/preview';
import { ProcessingScheduler } from './services/processing';
import { ProjectStore } from './services/projects';
import { projectsFolder } from './services/projects-folder';
import { resolveRuntimePaths } from './services/runtime-paths';
import { SettingsStore } from './services/settings';
import { afterWork } from './services/when-done';
import { applyWindowAppearance, resolveStartupTheme } from './window/appearance';
import { createWindow } from './window/create-window';
import { grantMediaScheme, registerMediaProtocol } from './window/media-protocol';

// What a render in progress is called on disk until it is muxed.
const PART_SUFFIX = '.part.mkv';

// Prefer the discrete GPU on hybrid laptops — the inference and encode pipeline needs it.
app.commandLine.appendSwitch('force_high_performance_gpu');

// userData (settings, queue) lives at %APPDATA%/<name> — deterministic, not the scoped npm name.
app.setName('enhancr');

grantMediaScheme();

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let settings: SettingsStore;
let pipeline: PipelineClient;
let jobs: JobStore;
let previews: PreviewService;
let projects: ProjectStore;
let processing: ProcessingScheduler;
let exporter: ExportService;
let mainWindow: BrowserWindow | null = null;
let blockerId: number | null = null;

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null); // nothing the shell needs

  settings = new SettingsStore(app.getPath('userData'));
  const documents = app.getPath('documents');
  const runtime = resolveRuntimePaths(settings.get(), app.getAppPath(), {
    resources: app.isPackaged ? process.resourcesPath : null,
  });
  pipeline = new PipelineClient({
    pythonEnv: runtime.pythonEnv,
    backendModule: 'pipeline',
    home: runtime.home,
  });
  jobs = new JobStore({
    pipeline,
    dataDir: app.getPath('userData'),
    onUpdate: (state) => send({ type: 'job:updated', state }),
    onOrdered: (ids) => send({ type: 'jobs:ordered', ids }),
    onQueueState: (state) => send({ type: 'queue:state', state }),
    onDrained: (whenDone) => afterWork(whenDone),
    onRemoved: (id) => send({ type: 'job:removed', id }),
    onLog: (id, line) => send({ type: 'job:log', id, line }),
    onPipelineStatus: (connected) => send({ type: 'pipeline:status', connected }),
    onEngineProgress: (buildId, phase) => send({ type: 'engine:progress', buildId, phase }),
    onActivity: (running) => keepAwake(running),
  });
  previews = new PreviewService({
    pipeline,
    jobs,
    dir: previewsPath(app.getPath('userData')),
    onState: (state) => send({ type: 'preview:state', state }),
  });

  registerMediaProtocol();
  // The project is the user's: it lives in their Documents folder, never in the app's data —
  // and so is the material made of it.
  const projectFolder = () => projectsFolder(settings.get().paths, documents);
  projects = new ProjectStore({ folder: projectFolder, now: Date.now });
  processing = new ProcessingScheduler({
    pipeline,
    projectsFolder: projectFolder,
    onState: (state) => send({ type: 'processing:state', state }),
  });
  exporter = new ExportService({
    pipeline,
    processing,
    projectsFolder: projectFolder,
    // A project that names no folder of its own is exported where every finished video goes.
    outputFolder: () => outputDir({ settings, documents }),
    onState: (state) => send({ type: 'export:state', state }),
    busy: () => jobs.busy,
    afterWork,
  });

  registerIpc({
    settings,
    jobs,
    previews,
    projects,
    processing,
    exports: exporter,
    pipeline,
    runtime,
    openPath: (folder) => shell.openPath(folder),
    documents,
  });

  await prepareOutputFolder(documents);
  await previews.prepare();

  pipeline.start();
  await jobs.load();

  const initialTheme = resolveStartupTheme(
    settings.get().appearance,
    nativeTheme.shouldUseDarkColors,
  );
  mainWindow = createWindow(initialTheme);
  applyWindowAppearance(mainWindow, initialTheme);
  syncWindowState();
  mainWindow.on('maximize', syncWindowState);
  mainWindow.on('unmaximize', syncWindowState);

  // The backend started before there was a window to tell: whoever just loaded hears where things stand.
  mainWindow.webContents.on('did-finish-load', () => {
    send({ type: 'pipeline:status', connected: pipeline.connected });
    send({ type: 'queue:state', state: jobs.state() });
    send({ type: 'processing:state', state: processing.state() });
    send({ type: 'export:state', state: exporter.state() });
    syncWindowState();
  });

  app.on('second-instance', () => {
    if (mainWindow === null) {
      return;
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    mainWindow.focus();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // The queue is saved as it is; stopping the backend takes its render down with it.
  jobs?.dispose();
  processing?.dispose();
  pipeline?.stop();
});

/** One guarded push — the backend outlives the window (close during a job). */
function send(event: IpcEvent): void {
  if (mainWindow !== null && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('event', event);
  }
}

/** Whether the window fills the screen is the window's to say — a frameless one has no other way to show it. */
function syncWindowState(): void {
  if (mainWindow !== null && !mainWindow.isDestroyed()) {
    send({ type: 'window:state', maximized: mainWindow.isMaximized() });
  }
}

/** Sleep is blocked only while work is in flight; released when the queue drains. */
function keepAwake(running: boolean): void {
  if (running && blockerId === null) {
    blockerId = powerSaveBlocker.start('prevent-app-suspension');
  } else if (!running && blockerId !== null) {
    powerSaveBlocker.stop(blockerId);
    blockerId = null;
  }
}

/** The output folder exists before the first job, and holds no half-made render. */
async function prepareOutputFolder(documents: string): Promise<void> {
  const folder = outputDir({ settings, documents });
  await fs.mkdir(folder, { recursive: true });
  const leftovers = (await fs.readdir(folder)).filter((name) => name.endsWith(PART_SUFFIX));

  // Only an interrupted render writes that name, and the app runs as one instance.
  for (const leftover of leftovers) {
    await fs.rm(path.join(folder, leftover), { force: true });
  }

  if (settings.get().paths.outputDir === null) {
    // Persisted so the renderer shows a concrete folder from the first moment.
    settings.set({ ...settings.get(), paths: { ...settings.get().paths, outputDir: folder } });
  }
}
