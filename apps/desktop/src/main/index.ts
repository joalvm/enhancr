import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, Menu, net, powerSaveBlocker, protocol } from 'electron';
import { registerIpc } from './ipc';
import { JobStore } from './services/jobs';
import { PipelineClient } from './services/pipeline';
import { defaultOutputDir, SettingsStore } from './services/settings';

// Prefer the discrete GPU on hybrid laptops — inference/encode pipeline needs it.
app.commandLine.appendSwitch('force_high_performance_gpu');

// Long-running JSONL decode of y4m streams benefits from larger GC heap ceiling.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');

// userData (settings, queue) lives at %APPDATA%/<name> — deterministic, not the scoped npm name.
app.setName('enhancr');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// Extensions the preview player is allowed to stream — same set the picker accepts.
const MEDIA_EXTENSIONS = new Set(['mkv', 'mp4', 'mov', 'webm', 'avi', 'ts', 'gif']);

// `media://` streams picked local videos to the renderer's <video> element.
// Must be registered before `ready` so the privilege applies to the first load.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function registerMediaProtocol(): void {
  protocol.handle('media', async (request) => {
    // Form used by the renderer: media:///<abs-path> — the drive colon is
    // percent-encoded, slashes stay literal.
    const file = decodeURIComponent(new URL(request.url).pathname).replace(/^\/(?=[A-Za-z]:)/, '');
    const extension = file.split('.').pop()?.toLowerCase() ?? '';
    if (!MEDIA_EXTENSIONS.has(extension)) {
      return new Response('Unsupported media type', { status: 415 });
    }
    try {
      return await net.fetch(pathToFileURL(file).toString());
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

let settings: SettingsStore;
let pipeline: PipelineClient;
let jobs: JobStore;
let blockerId: number | null = null;
let mainWindow: BrowserWindow | null = null;

/** One guarded push — the backend outlives the window (close during a job). */
function send(event: unknown): void {
  if (mainWindow !== null && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('event', event);
  }
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: false, // custom titlebar in renderer — the minimalist shell owns the chrome
    titleBarStyle: 'hidden',
    backgroundColor: '#0e0f12',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false, // keep HLS preview and progress smooth while occluded
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Dev diagnostics: renderer console → main stdout (visible in the dev log).
  if (!app.isPackaged) {
    win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
      console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
    });
  }

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // remove default menu — nothing the shell needs

  settings = new SettingsStore(app.getPath('userData'));

  // The output folder always exists before the first job — created on startup
  // and persisted into settings so the renderer sees a concrete path.
  const outputDir = settings.get().paths.outputDir ?? defaultOutputDir(app.getPath('documents'));
  fs.mkdirSync(outputDir, { recursive: true });
  if (settings.get().paths.outputDir == null) {
    settings.set({ ...settings.get(), paths: { ...settings.get().paths, outputDir } });
  }

  pipeline = new PipelineClient({
    pythonEnv: settings.get().paths.pythonEnv ?? null,
    backendModule: 'pipeline',
    home: settings.get().paths.home ?? null,
  });
  jobs = new JobStore({
    pipeline,
    dataDir: app.getPath('userData'),
    onUpdate(state) {
      send({ type: 'job:updated', state });

      // Block sleep while work is in flight; release when the queue drains.
      const running = jobs.runningCount() > 0;
      if (running && blockerId === null) {
        blockerId = powerSaveBlocker.start('prevent-app-suspension');
      } else if (!running && blockerId !== null) {
        powerSaveBlocker.stop(blockerId);
        blockerId = null;
      }
    },
    onRemoved(id) {
      send({ type: 'job:removed', id });
    },
    onLog(id, line) {
      send({ type: 'job:log', id, line });
    },
    onPipelineStatus(connected) {
      send({ type: 'pipeline:status', connected });
    },
  });

  pipeline.start();
  jobs.load();
  jobs.pump();

  registerIpc({ settings, jobs, pipeline });
  registerMediaProtocol();

  mainWindow = createWindow();

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  pipeline.stop();
});
